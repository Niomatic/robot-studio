import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runProcess } from '../firmware/process';
import { PRUSASLICER } from './releases';

export interface LocatedSlicer {
  /** The console program: it slices without opening a window. */
  exe: string;
  version: string;
  /** True when it is the copy Robot Studio installed itself. */
  managed: boolean;
  /** Its vendor bundles: one .ini for each maker of printers. */
  profilesDir: string;
}

const EXE = process.platform === 'win32' ? 'prusa-slicer-console.exe' : 'prusa-slicer';

/** Where Robot Studio keeps its own copy. */
export const managedSlicerDir = (toolsDir: string): string => join(toolsDir, 'prusaslicer');
export const managedSlicerPath = (toolsDir: string): string => join(managedSlicerDir(toolsDir), PRUSASLICER.assets['win32-x64'].folder, EXE);

function candidates(toolsDir: string): { path: string; managed: boolean }[] {
  const env = process.env;
  const list = [
    { path: env.ROBOT_STUDIO_PRUSASLICER ?? '', managed: false },
    { path: managedSlicerPath(toolsDir), managed: true },
  ];
  if (process.platform === 'win32') list.push({ path: join(env.ProgramFiles ?? 'C:\\Program Files', 'Prusa3D', 'PrusaSlicer', EXE), managed: false });
  return list.filter((c) => c.path && existsSync(c.path));
}

/** Finds a working PrusaSlicer: an explicit override, our own copy, then where its installer puts it. */
export async function locateSlicer(toolsDir: string): Promise<LocatedSlicer | null> {
  for (const c of candidates(toolsDir)) {
    const profilesDir = join(dirname(c.path), 'resources', 'profiles');
    if (!existsSync(profilesDir)) continue;
    const r = await runProcess(c.path, ['--help'], { timeoutMs: 20_000 });
    const version = /^PrusaSlicer-(\d+\.\d+\.\d+\S*)/m.exec(r.stdout + r.stderr)?.[1];
    if (version) return { exe: c.path, version, managed: c.managed, profilesDir };
  }
  return null;
}
