import { existsSync, statSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { runProcess } from '../firmware/process';

export interface ClangdLocation {
  available: boolean;
  path?: string;
  version?: string;
  error?: string;
}

/** Only host configuration and installed tools choose the executable; project data cannot. */
export async function locateClangd(toolsDir?: string): Promise<ClangdLocation> {
  const executable = process.platform === 'win32' ? 'clangd.exe' : 'clangd';
  const paths = [
    process.env.ROBOT_STUDIO_CLANGD,
    toolsDir ? join(toolsDir, 'clangd', 'bin', executable) : undefined,
    ...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((folder) => join(folder.replace(/^"|"$/g, ''), executable)),
    join(process.cwd(), '.tools', 'clangd_23.1.0', 'bin', executable),
  ];
  const errors: string[] = [];
  for (const file of new Set(paths.filter((value): value is string => !!value).map((value) => resolve(value)))) {
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    const result = await runProcess(file, ['--version'], { timeoutMs: 10_000 });
    const version = /\bclangd version\s+([^\s]+)/i.exec(result.stdout + result.stderr)?.[1];
    if (result.code === 0 && version) return { available: true, path: file, version };
    errors.push(result.timedOut ? `${file} timed out.` : `${file} did not return a clangd version.`);
  }
  return { available: false, error: errors[0] ?? 'clangd was not found. Install clangd or set ROBOT_STUDIO_CLANGD to its executable.' };
}
