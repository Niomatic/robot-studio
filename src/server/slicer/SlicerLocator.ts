import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { SlicerCore, SlicerProgramSpec } from '@core/slicing';
import { runProcess } from '../firmware/process';

export interface LocatedSlicer {
  core: SlicerCore;
  /** The program that slices without opening a window. */
  exe: string;
  version: string;
  /** True when it is the copy Robot Studio installed itself. */
  managed: boolean;
  /** Its profiles as a slicer of PrusaSlicer's family ships them: one file for each maker of printers. */
  profilesDir: string;
}

const WINDOWS = process.platform === 'win32';

/** A program's file name on this computer. */
const exeOf = (program: SlicerProgramSpec): string => (WINDOWS ? `${program.exe}.exe` : program.exe);

/** Where Robot Studio keeps its own copy of a slicer's program: a folder named after the slicer, in its tools. */
export const managedSlicerDir = (toolsDir: string, core: SlicerCore): string => join(toolsDir, core);
/** That copy's program, once the pinned release is unpacked; undefined where the release has no build for this computer. */
export function managedSlicerPath(toolsDir: string, core: SlicerCore, program: SlicerProgramSpec): string | undefined {
  // The folder the release unpacks into is the same on every platform it is built for.
  const folder = (program.assets[`${process.platform}-${process.arch}`] ?? Object.values(program.assets)[0])?.folder;
  return folder ? join(managedSlicerDir(toolsDir, core), folder, exeOf(program)) : undefined;
}

function candidates(toolsDir: string, core: SlicerCore, program: SlicerProgramSpec): { path: string; managed: boolean }[] {
  const env = process.env;
  const list = [
    { path: (program.env && env[program.env]) || '', managed: false },
    { path: managedSlicerPath(toolsDir, core, program) ?? '', managed: true },
  ];
  if (WINDOWS && program.installed?.length) list.push({ path: join(env.ProgramFiles ?? 'C:\\Program Files', ...program.installed, exeOf(program)), managed: false });
  return list.filter((c) => c.path && existsSync(c.path));
}

/** The version PrusaSlicer says it is: it prints it with its help. */
export async function prusaVersion(exe: string): Promise<string | undefined> {
  if (!existsSync(join(dirname(exe), 'resources', 'profiles'))) return undefined;
  const r = await runProcess(exe, ['--help'], { timeoutMs: 20_000 });
  return /^PrusaSlicer-(\d+\.\d+\.\d+\S*)/m.exec(r.stdout + r.stderr)?.[1];
}

/**
 * Finds a working copy of a slicer's program: an explicit override, our own copy, then where its installer puts
 * it. `version` asks the program what it is — each slicer its own way, a slicer of an add-on through its driver —
 * and says undefined for a file that is not that slicer.
 */
export async function locateSlicer(toolsDir: string, core: SlicerCore, program: SlicerProgramSpec, version: (exe: string, tmp: string) => Promise<string | undefined>): Promise<LocatedSlicer | null> {
  const tmp = join(tmpdir(), 'robot-studio-slicers');
  for (const c of candidates(toolsDir, core, program)) {
    mkdirSync(tmp, { recursive: true });
    const said = await version(c.path, tmp).catch(() => undefined);
    if (typeof said === 'string' && said) return { core, exe: c.path, version: said.slice(0, 40), managed: c.managed, profilesDir: join(dirname(c.path), 'resources', 'profiles') };
  }
  return null;
}
