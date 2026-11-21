import { existsSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { runProcess } from '../firmware/process';

/**
 * The Python interpreters installed on this computer (brief 126): what the Windows `py` launcher
 * knows, what is on the PATH. Each is run once to ask its version; one that does not answer is
 * not offered. The Microsoft Store's stand-in (WindowsApps) is never run: it opens the Store.
 */

export interface Interpreter {
  path: string;
  version: string;
  /** Where it was found. */
  source: 'py launcher' | 'PATH' | 'added';
  /** The one the `py` launcher picks by itself. */
  launcherDefault?: boolean;
}

/** `py -0p` lines: ` -V:3.12 *        C:\Python312\python.exe`. */
export function parsePyLauncher(text: string): { path: string; launcherDefault: boolean }[] {
  return text
    .split(/\r?\n/)
    .map((line) => /^\s*-V:\S+\s+(\*)?\s*(.+?)\s*$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m && /python[\d.]*(\.exe)?$/i.test(m[2]))
    .map((m) => ({ path: m[2], launcherDefault: !!m[1] }));
}

const isStoreStub = (path: string) => /[\\/]WindowsApps[\\/]/i.test(path);
const key = (path: string) => (process.platform === 'win32' ? path.toLowerCase() : path);

/** The version an interpreter says it is, or null when it does not behave like Python. */
export async function probe(path: string): Promise<string | null> {
  if (isStoreStub(path)) return null;
  const r = await runProcess(path, ['-I', '-c', 'import sys; print("%d.%d.%d" % sys.version_info[:3])'], { timeoutMs: 8000 });
  const v = r.code === 0 ? /^(\d+\.\d+\.\d+)\s*$/.exec(r.stdout.trim()) : null;
  return v ? v[1] : null;
}

export async function findInterpreters(): Promise<Interpreter[]> {
  const found = new Map<string, Omit<Interpreter, 'version'>>();
  if (process.platform === 'win32') {
    const py = await runProcess('py', ['-0p'], { timeoutMs: 8000 });
    for (const p of parsePyLauncher(py.stdout + py.stderr)) found.set(key(p.path), { path: p.path, source: 'py launcher', launcherDefault: p.launcherDefault });
  }
  const where = process.platform === 'win32' ? await runProcess('where', ['python'], { timeoutMs: 8000 }) : await runProcess('which', ['-a', 'python3', 'python'], { timeoutMs: 8000 });
  for (const line of where.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) if (!found.has(key(line))) found.set(key(line), { path: line, source: 'PATH' });
  const probed = await Promise.all([...found.values()].map(async (i) => ({ ...i, version: await probe(i.path) })));
  return probed
    .filter((i): i is Interpreter => !!i.version)
    .sort((a, b) => Number(!!b.launcherDefault) - Number(!!a.launcherDefault) || b.version.localeCompare(a.version, undefined, { numeric: true }));
}

/** Give Python's child commands and native libraries access to the same environment as Python. */
export function interpreterEnvironment(path: string): Record<string, string> {
  const bin = dirname(path);
  const prefixes = [bin, dirname(bin)];
  const venv = prefixes.find((dir) => existsSync(join(dir, 'pyvenv.cfg')));
  const conda = prefixes.find((dir) => existsSync(join(dir, 'conda-meta')));
  const dirs = conda && process.platform === 'win32'
    ? [conda, join(conda, 'Library', 'mingw-w64', 'bin'), join(conda, 'Library', 'usr', 'bin'), join(conda, 'Library', 'bin'), join(conda, 'Scripts'), join(conda, 'bin')]
    : [bin];
  const envKey = (name: string) => process.platform === 'win32' ? Object.keys(process.env).find((key) => key.toUpperCase() === name) ?? name : name;
  const pathKey = envKey('PATH');
  return {
    [pathKey]: [...dirs, process.env[pathKey]].filter(Boolean).join(delimiter),
    [envKey('PYTHONHOME')]: '',
    [envKey('PYTHONPATH')]: '',
    [envKey('VIRTUAL_ENV')]: venv ?? '',
    [envKey('CONDA_PREFIX')]: conda ?? '',
  };
}
