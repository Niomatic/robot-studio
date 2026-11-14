// Writes the sample packages (samples/) from the code that builds them.
//
//   npm run samples
//
// The app opens a sample from its package; src/core/samples is where the robot is designed.
// After changing that code, run this and commit what it wrote — `npm test` says when it was forgotten.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = spawnSync(process.execPath, [resolve(root, 'node_modules/vitest/vitest.mjs'), 'run', 'src/server/samples/shipped.test.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, ROBOT_STUDIO_WRITE_SAMPLES: '1' },
});
process.exit(run.status ?? 1);
