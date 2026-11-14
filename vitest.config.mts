import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Headless tests: the pure core, and the server (MCP included) on a temporary data folder.
// They never touch the running app or the user's projects.
export default defineConfig({
  resolve: { alias: { '@core': resolve(import.meta.dirname, 'src/core'), '@': resolve(import.meta.dirname, 'src/renderer/src') } },
  test: { include: ['src/**/*.test.{ts,tsx}'], environment: 'node' },
});
