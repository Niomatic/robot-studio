import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

const alias = {
  '@core': resolve(__dirname, 'src/core'),
  '@': resolve(__dirname, 'src/renderer/src'),
};

export default defineConfig({
  // Electron main process + the embedded studio server (src/server).
  // Packages listed under "dependencies" stay external; everything else (three, core) is bundled.
  main: {
    resolve: { alias },
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/main/index.ts'),
          // The CAD kernel runs in a worker thread; it needs its own file next to the main bundle.
          'kernel-worker': resolve(__dirname, 'src/server/kernel/worker.ts'),
          // So does the EDA core: routing a board blocks its thread for seconds.
          'eda-worker': resolve(__dirname, 'src/server/eda/worker.ts'),
          // And the physics drive: a robot driven in real time is stepped many times a second.
          'sim-worker': resolve(__dirname, 'src/server/sim/worker.ts'),
          'compute-worker': resolve(__dirname, 'src/server/compute/worker.ts'),
        },
      },
    },
  },
  // The UI. It also runs in a plain browser at http://localhost:5173 during development.
  renderer: {
    resolve: { alias },
    plugins: [react()],
    server: { port: 5173, strictPort: true },
  },
});
