// An isolated Node backend for the web UI. No Electron window or desktop input.
// Keep `npm run dev` running for Vite, then open the printed URL in a background browser.
import { mkdtempSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, '.tools/web-sandbox');
await build({
  configFile: false,
  root,
  resolve: { alias: { '@core': resolve(root, 'src/core') } },
  build: {
    ssr: true,
    outDir: output,
    emptyOutDir: false,
    rollupOptions: {
      input: {
        index: resolve(root, 'src/server/web.ts'),
        'kernel-worker': resolve(root, 'src/server/kernel/worker.ts'),
        'eda-worker': resolve(root, 'src/server/eda/worker.ts'),
        'sim-worker': resolve(root, 'src/server/sim/worker.ts'),
        'compute-worker': resolve(root, 'src/server/compute/worker.ts'),
      },
      output: { format: 'cjs', entryFileNames: '[name].js' },
    },
  },
});
// Every invocation gets its own data unless explicitly continuing an isolated fixture.
process.env.ROBOT_STUDIO_DATA_DIR ??= mkdtempSync(resolve(output, 'data-'));
process.env.ROBOT_STUDIO_PORT ??= '7831';
await import(pathToFileURL(resolve(output, 'index.js')).href);
