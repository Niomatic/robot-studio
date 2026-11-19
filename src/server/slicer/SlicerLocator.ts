import { existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { SlicerCore } from '@core/slicing';
import { runProcess } from '../firmware/process';
import { SLICER_RELEASES } from './releases';

export interface LocatedSlicer {
  core: SlicerCore;
  /** The program that slices without opening a window. */
  exe: string;
  version: string;
  /** True when it is the copy Robot Studio installed itself. */
  managed: boolean;
  /** Its profiles as it ships them: one file for each maker of printers. */
  profilesDir: string;
}

const WINDOWS = process.platform === 'win32';

/** What each slicer's program is called, the variable that names another copy of it, and where its own installer puts it. */
const PROGRAM: Record<SlicerCore, { exe: string; env: string; dir: string; installed: string[] }> = {
  prusaslicer: { exe: WINDOWS ? 'prusa-slicer-console.exe' : 'prusa-slicer', env: 'ROBOT_STUDIO_PRUSASLICER', dir: 'prusaslicer', installed: ['Prusa3D', 'PrusaSlicer'] },
  orcaslicer: { exe: WINDOWS ? 'orca-slicer.exe' : 'orca-slicer', env: 'ROBOT_STUDIO_ORCASLICER', dir: 'orcaslicer', installed: ['OrcaSlicer'] },
};

/** The variable that points Robot Studio at a copy of a slicer installed elsewhere. */
export const slicerEnv = (core: SlicerCore): string => PROGRAM[core].env;

/** Where Robot Studio keeps its own copy. */
export const managedSlicerDir = (toolsDir: string, core: SlicerCore): string => join(toolsDir, PROGRAM[core].dir);
export const managedSlicerPath = (toolsDir: string, core: SlicerCore): string => join(managedSlicerDir(toolsDir, core), SLICER_RELEASES[core].assets['win32-x64'].folder, PROGRAM[core].exe);

function candidates(toolsDir: string, core: SlicerCore): { path: string; managed: boolean }[] {
  const env = process.env;
  const list = [
    { path: env[PROGRAM[core].env] ?? '', managed: false },
    { path: managedSlicerPath(toolsDir, core), managed: true },
  ];
  if (WINDOWS) list.push({ path: join(env.ProgramFiles ?? 'C:\\Program Files', ...PROGRAM[core].installed, PROGRAM[core].exe), managed: false });
  return list.filter((c) => c.path && existsSync(c.path));
}

/**
 * The version a program says it is. PrusaSlicer prints it. OrcaSlicer has no console of its own — its help would
 * open one — so it is asked to do nothing ("--info" of no file) and to keep a log, whose first line says it.
 */
async function versionOf(core: SlicerCore, exe: string): Promise<string | undefined> {
  if (core === 'prusaslicer') {
    const r = await runProcess(exe, ['--help'], { timeoutMs: 20_000 });
    return /^PrusaSlicer-(\d+\.\d+\.\d+\S*)/m.exec(r.stdout + r.stderr)?.[1];
  }
  const log = join(tmpdir(), `robot-studio-orca-${process.pid}-${Date.now().toString(36)}.log`);
  try {
    await runProcess(exe, ['--debug', '3', '--logfile', log, '--info'], { timeoutMs: 30_000 });
    return existsSync(log) ? /Current OrcaSlicer Version (\d+\.\d+\.\d+\S*)/.exec(readFileSync(log, 'utf8'))?.[1] : undefined;
  } finally {
    rmSync(log, { force: true });
  }
}

/** Finds a working copy of a slicer: an explicit override, our own copy, then where its installer puts it. */
export async function locateSlicer(toolsDir: string, core: SlicerCore): Promise<LocatedSlicer | null> {
  for (const c of candidates(toolsDir, core)) {
    const profilesDir = join(dirname(c.path), 'resources', 'profiles');
    if (!existsSync(profilesDir)) continue;
    const version = await versionOf(core, c.path).catch(() => undefined);
    if (version) return { core, exe: c.path, version, managed: c.managed, profilesDir };
  }
  return null;
}
