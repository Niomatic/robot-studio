import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { make_gcs_wrapper, SolveStatus } from '@salusoft89/planegcs';

const tolerance = { lengthMm: 1e-6, angleRad: 1e-8 };
const started = performance.now();
const wrapper = await make_gcs_wrapper();
const initialized = performance.now();
const cases = [];

function point(id, x, y, fixed = false) {
  return { id, type: 'point', x, y, fixed };
}

function rectangle({ height = true, conflicting = false } = {}) {
  const objects = [
    { type: 'param', name: 'width', value: 40 },
    { type: 'param', name: 'height', value: 20 },
    point('1', 0, 0, true), point('2', 38, 2),
    point('3', 37, 19), point('4', -1, 18),
    { id: '5', type: 'line', p1_id: '1', p2_id: '2' },
    { id: '6', type: 'line', p1_id: '2', p2_id: '3' },
    { id: '7', type: 'line', p1_id: '4', p2_id: '3' },
    { id: '8', type: 'line', p1_id: '1', p2_id: '4' },
    { id: '9', type: 'horizontal_l', l_id: '5' },
    { id: '10', type: 'vertical_l', l_id: '6' },
    { id: '11', type: 'horizontal_l', l_id: '7' },
    { id: '12', type: 'vertical_l', l_id: '8' },
    { id: '13', type: 'p2p_distance', p1_id: '1', p2_id: '2', distance: 'width' },
  ];
  if (height) objects.push({ id: '14', type: 'p2p_distance', p1_id: '1', p2_id: '4', distance: 'height' });
  if (conflicting) objects.push({ id: '15', type: 'p2p_distance', p1_id: '1', p2_id: '2', distance: 50 });
  return objects;
}

function load(objects) {
  wrapper.clear_data();
  wrapper.push_primitives_and_params(structuredClone(objects));
}

function diagnose() {
  const status = wrapper.solve();
  return {
    status,
    dof: wrapper.gcs.dof(),
    conflicting: wrapper.get_gcs_conflicting_constraints(),
    redundant: wrapper.get_gcs_redundant_constraints(),
    partiallyRedundant: wrapper.get_gcs_partially_redundant_constraints(),
  };
}

function applySuccessful(result) {
  assert.equal(result.status, SolveStatus.Success, `solve returned ${result.status}`);
  assert.deepEqual(result.conflicting, [], 'conflicting solutions must not be applied');
  wrapper.apply_solution();
  for (const primitive of wrapper.sketch_index.get_primitives()) {
    for (const value of Object.values(primitive)) {
      if (typeof value === 'number') assert(Number.isFinite(value), 'nonfinite solution');
    }
  }
}

function rectangleResidual(width, height) {
  const positions = ['1', '2', '3', '4'].map(id => wrapper.sketch_index.get_sketch_point(id));
  const expected = [[0, 0], [width, 0], [width, height], [0, height]];
  const maxMm = Math.max(...positions.flatMap((p, i) => [Math.abs(p.x - expected[i][0]), Math.abs(p.y - expected[i][1])]));
  assert(maxMm <= tolerance.lengthMm, `rectangle residual ${maxMm} mm`);
  return maxMm;
}

try {
  load(rectangle());
  let result = diagnose();
  assert.equal(result.dof, 0);
  applySuccessful(result);
  cases.push({ name: 'rectangle-40x20', ...result, maxPositionErrorMm: rectangleResidual(40, 20) });

  const idsBefore = wrapper.sketch_index.get_primitives().map(p => p.id);
  wrapper.set_sketch_param('width', 50);
  result = diagnose();
  assert.equal(result.dof, 0);
  applySuccessful(result);
  assert.deepEqual(wrapper.sketch_index.get_primitives().map(p => p.id), idsBefore);
  cases.push({ name: 'edit-width-50-stable-ids', ...result, maxPositionErrorMm: rectangleResidual(50, 20) });

  load(rectangle({ height: false }));
  result = diagnose();
  assert.equal(result.dof, 1);
  applySuccessful(result);
  cases.push({ name: 'underconstrained-one-dof', ...result });

  load(rectangle({ conflicting: true }));
  const unsolvedSnapshot = structuredClone(wrapper.sketch_index.get_primitives());
  result = diagnose();
  assert(result.conflicting.includes('13'), 'diagnostic must identify original width');
  assert(result.conflicting.includes('15'), 'diagnostic must identify incompatible width');
  assert.deepEqual(wrapper.sketch_index.get_primitives(), unsolvedSnapshot, 'failed/conflicting result must remain unapplied');
  cases.push({ name: 'conflicting-width-40-and-50', ...result, applied: false });

  load([
    point('1', -2, 3, true),
    { id: '2', type: 'circle', c_id: '1', radius: 4 },
    { id: '3', type: 'circle_radius', c_id: '2', radius: 6 },
  ]);
  result = diagnose();
  assert.equal(result.dof, 0);
  applySuccessful(result);
  const radiusErrorMm = Math.abs(wrapper.sketch_index.get_sketch_circle('2').radius - 6);
  assert(radiusErrorMm <= tolerance.lengthMm);
  cases.push({ name: 'circle-radius-six', ...result, radiusErrorMm });

  load([
    point('1', 0, 0, true), point('2', 20, 0, true), point('3', 6, 7),
    { id: '4', type: 'line', p1_id: '1', p2_id: '2' },
    { id: '5', type: 'line', p1_id: '1', p2_id: '3' },
    { id: '6', type: 'p2p_distance', p1_id: '1', p2_id: '3', distance: 10 },
    { id: '7', type: 'l2l_angle_ll', l1_id: '4', l2_id: '5', angle: Math.PI / 3 },
  ]);
  result = diagnose();
  assert.equal(result.dof, 0);
  applySuccessful(result);
  const end = wrapper.sketch_index.get_sketch_point('3');
  const angleErrorRad = Math.abs(Math.atan2(end.y, end.x) - Math.PI / 3);
  const maxPositionErrorMm = Math.max(Math.abs(end.x - 5), Math.abs(end.y - 5 * Math.sqrt(3)));
  assert(angleErrorRad <= tolerance.angleRad, `angle residual ${angleErrorRad}`);
  assert(maxPositionErrorMm <= tolerance.lengthMm);
  cases.push({ name: 'two-lines-pi-over-three', ...result, angleErrorRad, maxPositionErrorMm });

  let maxRepeatErrorMm = 0;
  for (let i = 0; i < 100; i++) {
    load(rectangle());
    wrapper.set_sketch_param('width', i % 2 ? 50 : 40);
    result = diagnose();
    assert.equal(result.dof, 0);
    applySuccessful(result);
    maxRepeatErrorMm = Math.max(maxRepeatErrorMm, rectangleResidual(i % 2 ? 50 : 40, 20));
  }
  cases.push({ name: 'clear-rebuild-after-conflict', iterations: 100, maxPositionErrorMm: maxRepeatErrorMm });
} finally {
  wrapper.destroy_gcs_module();
}

const evidence = {
  passed: true,
  package: '@salusoft89/planegcs', version: '1.3.0',
  portCommit: '9d26baef0b240fe0eef4186d4e5e5e66ec3620b7',
  freecadCommit: '5f8eac49f31626354ee69bf40616bac801ca5560',
  runtime: { node: process.versions.node, electron: process.versions.electron ?? null, platform: process.platform, arch: process.arch },
  tolerance,
  timingMs: { initialization: initialized - started, total: performance.now() - started },
  explicitSolverDeletion: true,
  cases,
};
const outputArg = process.argv.indexOf('--output');
if (outputArg >= 0) {
  const output = resolve(process.argv[outputArg + 1]);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(evidence, null, 2)}\n`);
}
console.log(JSON.stringify(evidence, null, 2));
