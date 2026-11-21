import { expect, it } from 'vitest';
import { normalizeFeatures, type Feature, type HoleFeature } from '@core/solid';
import { localKernel } from './Kernel';

const plate: Feature = { op: 'box', size: [20, 15, 8], center: [0, 0, 4] };
const shaft: Feature = { op: 'cylinder', radius: 3, height: 6, axis: [1, 0, 0] };
const die: Extract<Feature, { op: 'externalThread' }> = {
  op: 'externalThread', thread: 'M6', at: [6, 0, 0], axis: [-1, 0, 0], length: 3,
};
const tap: HoleFeature = { op: 'hole', diameter: 6, at: [-4, 0, 8], depth: 5, preset: { kind: 'tapped', size: 'M6' },
  profile: { type: 'tapped', thread: 'M6', depth: 3, representation: 'tap-drill' } };
const volume = async (features: Feature[]) => (await localKernel.build(normalizeFeatures(features), {})).derived.volume_mm3;

it('saves a grouped, standards-checked pilot and drills all locations from the chosen side', async () => {
  const both: HoleFeature = { ...tap, positions: [{ at: [4, 0, 0], axis: [0, 0, 1] }] };
  const stored = normalizeFeatures([plate, both]);
  expect(normalizeFeatures(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  expect(await volume(stored)).toBeCloseTo(2400 - 2 * Math.PI * 2.5 ** 2 * 5, 2);
  expect(() => normalizeFeatures([{ ...both, positions: [{ at: tap.at }] }])).toThrow(/duplicates/);
  await expect(volume([plate, { ...both, positions: [{ at: [44, 0, 8] }] }])).rejects.toThrow(/Position 2.*no material/);
  const clear: HoleFeature = { op: 'hole', at: [0, 0, 8], diameter: 6.6, preset: { kind: 'clearance', size: 'M6' } };
  await expect(volume([plate, clear, clear])).rejects.toThrow(/no material/);
  await expect(volume([plate, { ...clear, axis: [0, 0, 1] }])).rejects.toThrow(/away from/);
});

it('measures the actual circular shaft, checking its diameter, direction, entry and usable length', async () => {
  const topology = await localKernel.topology([shaft], {});
  expect(topology.faces.find(f => f.kind === 'cylinder')?.rims).toEqual(expect.arrayContaining([[0,0,0], [6,0,0]]));
  expect(await volume([shaft, die])).toBeCloseTo(Math.PI * 9 * 6, 2);
  await expect(volume([shaft, { ...die, length: 7 }])).rejects.toThrow(/6.000 mm/);
  await expect(volume([shaft, { ...die, thread: 'M5' }])).rejects.toThrow(/Ø5 mm external shaft/);
  await expect(volume([shaft, { ...die, axis: [1, 0, 0] }])).rejects.toThrow(/axis into the material/);
  await expect(volume([shaft, { ...die, at: [3, 0, 0] }])).rejects.toThrow(/end of an uninterrupted/);
  const shoulder: Feature = { op: 'cylinder', radius: 4, height: 2, base: [-2, 0, 0], axis: [1, 0, 0] };
  await expect(volume([shoulder, shaft, { ...die, at: [0, 0, 0], axis: [1, 0, 0] }])).rejects.toThrow(/shoulder blocks the die/);
});

it('checks an explicitly face-started custom drill and seat, while legacy holes retain their centered through line', async () => {
  const drill: HoleFeature = { op: 'hole', diameter: 3, at: [2, 0, 8], entry: 'face' };
  const expected = 2400 - Math.PI * 1.5 ** 2 * 8;
  expect(await volume([plate, drill])).toBeCloseTo(expected, 2);
  expect(normalizeFeatures([drill])).toEqual([drill]);
  await expect(volume([plate, { ...drill, at: [2, 0, 12] }])).rejects.toThrow(/entry point on a face/);
  await expect(volume([plate, { ...drill, at: [0, 0, 4] }])).rejects.toThrow(/entry point on a face/);
  await expect(volume([plate, { ...drill, axis: [0, 0, 1] }])).rejects.toThrow(/entry point on a face/);
  await expect(volume([plate, { ...drill, at: [21, 0, 8], profile: { type: 'counterbore', diameter: 6, depth: 2 } }])).rejects.toThrow(/entry point on a face/);
  await expect(volume([plate, { ...drill, profile: { type: 'counterbore', diameter: 6, depth: 9 } }])).rejects.toThrow(/actual thickness/);
  expect(await volume([plate, { op: 'hole', diameter: 3, at: [2, 0, 12], axis: [0, 0, 1] }])).toBeCloseTo(expected, 2);
});

it('cuts actual right-hand grooves in the shaft and pilot and round-trips helical faces through STEP', async () => {
  const external: Feature[] = [shaft, { ...die, representation: 'modeled' }];
  const result = await localKernel.snapshot(normalizeFeatures(external), {});
  expect(result.derived.volume_mm3).toBeLessThan(Math.PI * 9 * 6 - 12);
  expect(result.topology.faces.filter(f => f.kind === 'other').length).toBeGreaterThan(1);
  const bytes = await localKernel.exportAs(external, {}, 'step');
  const asset = 'aabbccddeeff0011.step';
  const imported = await localKernel.build([{ op: 'step', asset }], { [asset]: bytes });
  expect(imported.derived.volume_mm3).toBeCloseTo(result.derived.volume_mm3, 1);
  const pilot = await volume([plate, tap]);
  const thread = await volume([plate, { ...tap, profile: { type: 'tapped', thread: 'M6', depth: 3, representation: 'modeled' } }]);
  expect(pilot - thread).toBeGreaterThan(9);
  expect(pilot - thread).toBeLessThan(14);
}, 30000);
