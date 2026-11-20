import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// The spike's scripts run through vitest so they resolve the app's aliases; they are not part of `npm test`.
const root = resolve(import.meta.dirname, '../..');
export default defineConfig({
  root,
  resolve: { alias: { '@core': resolve(root, 'src/core'), '@': resolve(root, 'src/renderer/src') } },
  test: { include: ['spikes/learning/**/*.spike.ts'], environment: 'node', testTimeout: 900_000, hookTimeout: 900_000 },
});
