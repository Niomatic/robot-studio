// onnxruntime-node ships the binaries of every platform (about 300 MB). Keep this computer's; the rest is never loaded here.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = join(dirname(fileURLToPath(import.meta.url)), 'node_modules', 'onnxruntime-node', 'bin');
if (existsSync(bin)) {
  for (const napi of readdirSync(bin)) {
    for (const platform of readdirSync(join(bin, napi))) {
      if (platform !== process.platform) {
        rmSync(join(bin, napi, platform), { recursive: true, force: true });
        continue;
      }
      for (const arch of readdirSync(join(bin, napi, platform))) {
        if (arch !== process.arch) rmSync(join(bin, napi, platform, arch), { recursive: true, force: true });
      }
    }
  }
}
