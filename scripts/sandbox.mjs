// Starts a second, isolated Robot Studio window: its own data folder and its own port.
// Use it for demos, screenshots and MCP experiments so they never touch the real projects.
//
//   npm run sandbox
//   ROBOT_STUDIO_MCP=http://127.0.0.1:7811/mcp npm run mcp:smoke -- --demo
//
// It runs the current build in out/ (kept fresh by `npm run dev`) and, while the dev
// server is up, loads the live UI from it.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const electron = createRequire(import.meta.url)('electron'); // path of the Electron binary
const env = {
  ...process.env,
  ROBOT_STUDIO_DATA_DIR: process.env.ROBOT_STUDIO_DATA_DIR ?? mkdtempSync(join(tmpdir(), 'robot-studio-sandbox-')),
  ROBOT_STUDIO_PORT: process.env.ROBOT_STUDIO_PORT ?? '7811',
  ELECTRON_RENDERER_URL: process.env.ELECTRON_RENDERER_URL ?? 'http://localhost:5173',
};
delete env.ELECTRON_RUN_AS_NODE;

console.log(`sandbox data: ${env.ROBOT_STUDIO_DATA_DIR}`);
console.log(`sandbox MCP:  http://127.0.0.1:${env.ROBOT_STUDIO_PORT}/mcp`);
spawn(electron, ['.'], { stdio: 'inherit', env }).on('exit', (code) => process.exit(code ?? 0));
