import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { processFailure, runKicad } from './process';

export interface KicadStatus {
  available: boolean;
  path?: string;
  version?: string;
  supported: boolean;
  error?: string;
}

/** Executable paths come from the host environment, never from module or MCP input. */
function candidates(toolsDir?: string): string[] {
  const exe = process.platform === 'win32' ? 'kicad-cli.exe' : 'kicad-cli';
  const paths = [
    ...(toolsDir ? [join(toolsDir, 'kicad', 'bin', exe), join(toolsDir, 'kicad', exe)] : []),
    join(process.cwd(), '.tools', 'kicad', 'bin', exe),
    join(process.cwd(), '.tools', 'kicad', exe),
    'kicad-cli',
  ];
  if (process.platform === 'win32') {
    const root = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'KiCad');
    if (existsSync(root)) {
      const versions = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name)).map((entry) => entry.name);
      versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      paths.push(...versions.map((version) => join(root, version, 'bin', exe)));
    }
  }
  return paths.filter((path) => path === 'kicad-cli' || existsSync(path));
}

export async function locateKicad(toolsDir?: string, signal?: AbortSignal): Promise<KicadStatus> {
  const override = process.env.ROBOT_STUDIO_KICAD_CLI;
  const paths = override ? [override] : candidates(toolsDir);
  let failure = '';
  let unsupported: KicadStatus | undefined;
  for (const path of paths) {
    const result = await runKicad(path, ['version'], { timeoutMs: 5000, signal });
    if (result.cancelled) throw new Error(processFailure(result));
    const version = result.stdout.trim();
    const major = /^(\d+)\.\d+(?:\.\d+)?(?:\s|$)/.exec(version);
    if (result.code === 0 && !result.error && major) {
      const supported = Number(major[1]) >= 9;
      if (supported) return { available: true, path, version, supported };
      unsupported ??= { available: true, path, version, supported, error: 'KiCad 9 or newer is required for the supported CLI commands.' };
      continue;
    }
    failure = processFailure(result);
    if (override) break;
  }
  return unsupported ?? { available: false, supported: false, error: `KiCad CLI was not found or could not run. Install KiCad 9 or newer, or set ROBOT_STUDIO_KICAD_CLI to its executable.${override ? ` ${failure}` : ''}` };
}
