// Starts Robot Studio in live-development mode:
//   • the UI hot-reloads (Vite HMR),
//   • the Electron main process and the embedded server restart when their code changes.
//
// ELECTRON_RUN_AS_NODE is removed because terminals inside Electron-based apps
// (VS Code, Claude) can leak it, which would make Electron start as plain Node.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../node_modules/electron-vite/bin/electron-vite.js', import.meta.url));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

// A half-saved change (one file edited, the next not yet) can make the app fail at start-up,
// and electron-vite then ends the whole session. Start it again instead, so the next save
// heals it. Closing the window (exit code 0) still stops the session.
const MAX_RESTARTS = 30;
let restarts = 0;
let stopping = false;
let child;

function start() {
  const startedAt = Date.now();
  child = spawn(process.execPath, [bin, 'dev', '--watch', ...process.argv.slice(2)], { stdio: 'inherit', env });
  child.on('exit', (code) => {
    if (stopping || !code) process.exit(code ?? 0);
    if (Date.now() - startedAt > 60_000) restarts = 0; // it ran for a while, so this is a new failure
    if (++restarts > MAX_RESTARTS) {
      console.error('[dev] the app keeps failing to start — giving up. Fix the error above and run "npm run dev" again.');
      process.exit(code);
    }
    console.error(`[dev] the app exited with code ${code}; starting it again in 2 s…`);
    setTimeout(start, 2000);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    child?.kill(signal);
  });
}
start();
