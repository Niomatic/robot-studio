import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { locateKicad } from '../../kicad/locator';

export const FREEROUTING_VERSION = '2.5.0';
export const FREEROUTING_SHA256 = 'f6f51bb02245e8e717f9359bd260cc9c5c0b1bc0acc8b7cb2cd5b8ffeb5de3c7';
const JAVA_SHA256 = 'f961fb8db73c7c546821bc6d30fdaa8ce2458da460a5e75e2c39189cd107e6ba';
export interface AutorouterStatus { available: boolean; engine: 'Freerouting'; version: string; jar?: string; java?: string; python?: string; kicad?: string; error?: string }
const verified = new Map<string, string>();

function matches(file: string, sha256: string): boolean {
  if (!existsSync(file)) return false;
  const stat = statSync(file), key = `${file}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
  let digest = verified.get(key);
  if (!digest) { digest = createHash('sha256').update(readFileSync(file)).digest('hex'); verified.set(key, digest); }
  return digest === sha256;
}

/** Only pinned, host-managed binaries run; the unverified Graal CLI is never selected. */
export async function locateAutorouter(toolsDir?: string): Promise<AutorouterStatus> {
  const status: AutorouterStatus = { available: false, engine: 'Freerouting', version: FREEROUTING_VERSION };
  if (process.platform !== 'win32') return { ...status, error: 'The verified Freerouting runtime currently supports Windows x64.' };
  const roots = [
    process.env.ROBOT_STUDIO_FREEROUTING_DIR,
    toolsDir && join(toolsDir, 'freerouting', FREEROUTING_VERSION),
    process.env.APPDATA && join(process.env.APPDATA, 'Robot Studio', 'tools', 'freerouting', FREEROUTING_VERSION),
    join(process.cwd(), '.tools', 'freerouting', FREEROUTING_VERSION),
  ].filter((root): root is string => !!root).map((root) => resolve(root));
  for (const root of new Set(roots)) {
    const jar = join(root, 'freerouting.jar'), java = join(root, 'jre', 'bin', 'java.exe');
    if (!matches(jar, FREEROUTING_SHA256) || !matches(java, JAVA_SHA256)) continue;
    const cli = await locateKicad(toolsDir);
    if (!cli.path || cli.version !== '10.0.8') return { ...status, error: 'The verified DSN/SES bridge requires KiCad 10.0.8 with its bundled Python.' };
    const python = join(dirname(cli.path), 'python.exe');
    if (!existsSync(python)) return { ...status, error: 'KiCad bundled Python is missing beside kicad-cli.exe.' };
    return { ...status, available: true, jar, java, python, kicad: cli.path };
  }
  return { ...status, error: 'Install the verified Freerouting 2.5.0 JAR and Temurin 25.0.5+8 runtime in tools/freerouting/2.5.0. Automatic routing did not run; no substitute copper was stored.' };
}
