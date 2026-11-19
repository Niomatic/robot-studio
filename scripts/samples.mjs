// Writes the sample packages (samples/) from the code that builds them.
//
//   npm run samples
//   npm run samples -- tripod-t2
//
// The app opens a sample from its package; src/core/samples is where the robot is designed.
// After changing that code, run this and commit what it wrote — `npm test` says when it was forgotten.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const suites = {
  hexapod: 'src/server/samples/shipped.test.ts',
  'tripod-t2': 'src/server/samples/tripodCatalog.test.ts',
};
const requested = process.argv.slice(2);
for (const id of requested) {
  if (!Object.hasOwn(suites, id)) {
    console.error(`Unknown sample "${id}". Choose ${Object.keys(suites).join(', ')}.`);
    process.exit(1);
  }
}
const files = requested.length ? requested.map((id) => suites[id]) : Object.values(suites);
const run = spawnSync(process.execPath, [resolve(root, 'node_modules/vitest/vitest.mjs'), 'run', '--no-file-parallelism', ...files], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, ROBOT_STUDIO_WRITE_SAMPLES: '1' },
});
process.exit(run.status ?? 1);
