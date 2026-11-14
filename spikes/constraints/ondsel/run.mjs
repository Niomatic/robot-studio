import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const spike = fileURLToPath(new URL('../', import.meta.url));
const executable = resolve(spike, 'build/ondsel-probe/Release/constraint_probe.exe');
const results = [];
// The second fixed run verifies that an inconsistent request cannot poison the next process.
for (const fixture of ['fixed', 'fourbar', 'conflict', 'fixed']) {
  const stdout = execFileSync(executable, [fixture], {
    cwd: spike, encoding: 'utf8', timeout: 15_000, maxBuffer: 1_000_000, windowsHide: true,
  });
  const match = /^PROBE_RESULT (.+)$/m.exec(stdout);
  assert.ok(match, `No native result for ${fixture}`);
  const result = JSON.parse(match[1]);
  assert.equal(result.fixture, fixture);
  assert.ok(Number.isFinite(result.after_m));
  assert.equal(result.conflict_detected, fixture === 'conflict');
  assert.ok(result.before_m > 1e-4, 'Fixture must begin outside its constraint tolerance');
  assert.ok(fixture === 'conflict' ? result.after_m >= 0.01 : result.after_m <= 1e-7);
  if (fixture === 'fourbar') assert.equal(result.joints, 4);
  results.push(result);
}
process.stdout.write(`${JSON.stringify({ runtime: { node: process.versions.node, electron: process.versions.electron ?? null, platform: process.platform, arch: process.arch }, results }, null, 2)}\n`);
