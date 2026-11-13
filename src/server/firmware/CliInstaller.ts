import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { managedCliPath } from './CliLocator';
import { runProcess } from './process';
import { ARDUINO_CLI, cliAssetForThisPlatform } from './releases';

/**
 * Installs the pinned arduino-cli release into Robot Studio's own tools folder.
 * The archive is only unpacked after its size and SHA-256 match the pinned values.
 */
export async function installCli(toolsDir: string, log: (text: string) => void): Promise<string> {
  const asset = cliAssetForThisPlatform();
  if (!asset) throw new Error(`Robot Studio has no pinned arduino-cli build for ${process.platform}-${process.arch}. Install arduino-cli yourself and put it on PATH.`);

  const dir = join(toolsDir, 'arduino-cli');
  mkdirSync(dir, { recursive: true });
  log(`Downloading ${asset.file} (${(asset.size / 1e6).toFixed(1)} MB) from ${ARDUINO_CLI.source}…\n`);

  const res = await fetch(ARDUINO_CLI.baseUrl + asset.file, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status} ${res.statusText}.`);
  // shortcut: the 20 MB archive is held in memory, stream to disk if assets grow past ~200 MB.
  const data = Buffer.from(await res.arrayBuffer());
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (data.length !== asset.size || sha256 !== asset.sha256) {
    throw new Error(`The download does not match the pinned release (got ${data.length} bytes, sha256 ${sha256.slice(0, 16)}…). Nothing was installed.`);
  }
  log('Checksum verified. Unpacking…\n');

  const archive = join(dir, asset.file);
  writeFileSync(archive, data);
  // Windows ships bsdtar, which also unpacks zip; Git's GNU tar on PATH does not.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const r = await runProcess(tar, ['-xf', archive, '-C', dir], { timeoutMs: 120_000 });
  rmSync(archive, { force: true });
  if (r.code !== 0) throw new Error(`Could not unpack the archive: ${r.stderr.trim() || `tar exited with ${r.code}`}`);

  const exe = managedCliPath(toolsDir);
  if (!existsSync(exe)) throw new Error('The archive did not contain arduino-cli.');
  if (process.platform !== 'win32') chmodSync(exe, 0o755);
  log(`Installed arduino-cli ${ARDUINO_CLI.version} to ${exe}\n`);
  return exe;
}
