import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const result = spawnSync(resolve(root, 'node_modules/electron/dist/electron.exe'), [
  fileURLToPath(new URL('./probe.mjs', import.meta.url)),
  '--output', resolve(root, 'spikes/constraints/evidence/planegcs-wasm-electron.json'),
], {
  cwd: root,
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit',
  windowsHide: true,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
