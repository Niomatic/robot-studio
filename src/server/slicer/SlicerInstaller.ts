import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';
import { runProcess } from '../firmware/process';
import { managedSlicerDir, managedSlicerPath } from './SlicerLocator';
import { PRUSASLICER, slicerAssetForThisPlatform } from './releases';

/**
 * Installs the pinned PrusaSlicer release into Robot Studio's own tools folder. The archive is written to disk
 * as it arrives and unpacked only after its size and SHA-256 match the pinned values.
 */
export async function installSlicer(toolsDir: string, progress: (share: number | null, detail: string) => void, signal?: AbortSignal): Promise<string> {
  const asset = slicerAssetForThisPlatform();
  if (!asset) throw new Error(`Robot Studio has no pinned PrusaSlicer build for ${process.platform}-${process.arch}. Install PrusaSlicer ${PRUSASLICER.version} yourself and point ROBOT_STUDIO_PRUSASLICER at its console program.`);

  const dir = managedSlicerDir(toolsDir);
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, `${asset.file}.part`);
  const megabytes = (n: number) => `${(n / 1e6).toFixed(0)} MB`;
  try {
    progress(0, `Downloading ${asset.file} (${megabytes(asset.size)})`);
    const res = await fetch(asset.url, { redirect: 'follow', signal });
    if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status} ${res.statusText}.`);
    const hash = createHash('sha256');
    const file = createWriteStream(archive);
    let got = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      hash.update(chunk);
      got += chunk.byteLength;
      // More than was pinned is not the pinned file: stop before the disk fills.
      if (got > asset.size) throw new Error('The download is larger than the pinned release. Nothing was installed.');
      if (!file.write(chunk)) await once(file, 'drain');
      // Nine tenths of the bar is the download; the rest is unpacking.
      progress((got / asset.size) * 0.9, `Downloading ${asset.file} — ${megabytes(got)} of ${megabytes(asset.size)}`);
    }
    file.end();
    await once(file, 'finish');
    const sha256 = hash.digest('hex');
    if (got !== asset.size || sha256 !== asset.sha256) throw new Error(`The download does not match the pinned release (got ${got} bytes, sha256 ${sha256.slice(0, 16)}…). Nothing was installed.`);

    progress(0.92, 'Checksum verified. Unpacking');
    // Windows ships bsdtar, which also unpacks zip; Git's GNU tar on PATH does not.
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    const r = await runProcess(tar, ['-xf', archive, '-C', dir], { timeoutMs: 600_000, signal });
    if (r.code !== 0) throw new Error(`Could not unpack the archive: ${r.stderr.trim() || `tar exited with ${r.code}`}`);
  } finally {
    rmSync(archive, { force: true });
  }
  const exe = managedSlicerPath(toolsDir);
  if (!existsSync(exe)) throw new Error('The archive did not contain PrusaSlicer.');
  progress(1, `Installed PrusaSlicer ${PRUSASLICER.version}`);
  return exe;
}
