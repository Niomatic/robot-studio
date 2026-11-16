import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';

export const PNS_VERSION = '10.0.8';
export const PNS_SOURCE_COMMIT = 'e432beac2668303194ba2040274f9e5efe773fc0';
export interface PnsLocation { available: boolean; path?: string; version?: string; sourceCommit?: string; error?: string }

const executable = 'robot-pns.exe', baseRuntime = 'wxbase333u_vc14x_x64.dll';
const allowedFiles = new Set([
  executable, baseRuntime,
  ...['net', 'xml'].map((part) => `wxbase333u_${part}_vc14x_x64.dll`),
  ...['adv', 'aui', 'core', 'gl', 'html', 'media', 'propgrid', 'qa', 'ribbon', 'richtext', 'stc', 'webview', 'xrc'].map((part) => `wxmsw333u_${part}_vc14x_x64.dll`),
]);
const manifestSchema = z.object({
  engine: z.literal('kicad-pns'), version: z.literal(PNS_VERSION), sourceCommit: z.literal(PNS_SOURCE_COMMIT),
  platform: z.literal('win32-x64'), executable: z.literal(executable),
  files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/i)),
}).strict();

async function sha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** Only host-managed, pinned, fully hashed native runtimes may start a PNS session. */
export async function locatePns(toolsDir?: string): Promise<PnsLocation> {
  const status = { available: false, version: PNS_VERSION, sourceCommit: PNS_SOURCE_COMMIT };
  if (process.platform !== 'win32' || process.arch !== 'x64') return { ...status, error: 'The verified KiCad PNS runtime currently supports Windows x64.' };
  const roots = [...new Set([...(toolsDir ? [resolve(toolsDir, 'kicad-pns')] : []), resolve(process.cwd(), '.tools', 'kicad-pns')])];
  for (const root of roots) {
    let directory;
    try { directory = await lstat(root); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue; return { ...status, error: 'The KiCad PNS runtime folder could not be inspected.' }; }
    try {
      if (!directory.isDirectory() || directory.isSymbolicLink()) throw new Error('The KiCad PNS runtime must be a regular managed folder.');
      const manifestFile = join(root, 'manifest.json'), manifestStat = await lstat(manifestFile);
      if (!manifestStat.isFile() || manifestStat.isSymbolicLink() || manifestStat.size > 65536) throw new Error('The KiCad PNS manifest must be a regular file of at most 64 KiB.');
      const parsed = manifestSchema.safeParse(JSON.parse(await readFile(manifestFile, 'utf8')));
      if (!parsed.success) throw new Error('The KiCad PNS manifest does not match the pinned engine, version, source, platform or hash schema.');
      const files = parsed.data.files;
      if (!Object.hasOwn(files, executable) || !Object.hasOwn(files, baseRuntime)) throw new Error('The KiCad PNS manifest is missing its executable or wxWidgets base runtime hash.');
      if (Object.keys(files).some((name) => !allowedFiles.has(name))) throw new Error('The KiCad PNS manifest contains an unsupported file name or path.');
      for (const name of await readdir(root)) {
        if (/\.(?:exe|dll)$/i.test(name) && !Object.hasOwn(files, name)) throw new Error('The KiCad PNS runtime contains an unverified executable or DLL.');
      }
      for (const [name, expected] of Object.entries(files)) {
        const file = join(root, name), stat = await lstat(file);
        if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`The KiCad PNS runtime file ${name} must be a regular file.`);
        if (await sha256(file) !== expected.toLowerCase()) throw new Error(`KiCad PNS SHA256 verification failed for ${name}.`);
      }
      return { available: true, path: join(root, executable), version: PNS_VERSION, sourceCommit: PNS_SOURCE_COMMIT };
    } catch (error) {
      const message = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'The KiCad PNS runtime manifest or a declared runtime file is missing.' : error instanceof Error ? error.message : 'The KiCad PNS runtime could not be verified.';
      return { ...status, error: message };
    }
  }
  return { ...status, error: 'The verified KiCad PNS 10.0.8 runtime is missing from tools/kicad-pns. Native routing is unavailable.' };
}
