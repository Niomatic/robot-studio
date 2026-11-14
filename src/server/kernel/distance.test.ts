import { describe, expect, it } from 'vitest';
import { relativeMove, toWorld, type Pose } from '@core/interference';
import type { DistanceResult } from '@core/clearance';
import type { Feature } from '@core/solid';
import { localKernel } from './Kernel';

const still: Pose = { position: [0, 0, 0], rotation: [0, 0, 0] };
const shapes: Record<string, Feature[]> = {
  distanceBlock: [{ op: 'box', size: [10, 10, 10] }],
  distanceBar: [{ op: 'box', size: [10, 4, 2] }],
  distanceSmall: [{ op: 'box', size: [2, 2, 2] }],
  distanceRing: [
    { op: 'cylinder', radius: 10, height: 4, base: [0, 0, -2] },
    { op: 'cylinder', radius: 5, height: 4, base: [0, 0, -2], mode: 'cut' },
  ],
  distanceRod: [{ op: 'cylinder', radius: 3, height: 4, base: [0, 0, -2] }],
  distanceBad: [{ op: 'fillet', radius: 2 }],
};
const at = (x: number, y = 0, angle = 0): Pose => ({ position: [x, y, 0], rotation: [0, 0, angle] });
const check = async (b: string, pose: Pose, a = 'distanceBlock', from = still) => (await localKernel.distance(shapes, {}, [{ a, b, move: relativeMove(from, pose) }]))[0];
const success = (result: DistanceResult): Exclude<DistanceResult, { status: 'failed' }> => {
  if (result.status === 'failed') throw new Error(result.error);
  expect(Math.hypot(...result.pointA.map((v, i) => v - result.pointB[i]))).toBeCloseTo(result.distance_mm, 6);
  return result;
};

describe('kernel: exact distance and closest solid points', () => {
  it('measures a separated gap with one closest point on each solid', async () => {
    const result = success(await check('distanceBlock', at(12.25)));
    expect(result.status).toBe('separated');
    expect(result.distance_mm).toBeCloseTo(2.25, 6);
    expect(result.pointA[0]).toBeCloseTo(5, 6);
    expect(result.pointB[0]).toBeCloseTo(7.25, 6);
  });

  it('distinguishes touching, intersecting and contained solids', async () => {
    expect(success(await check('distanceBlock', at(10)))).toMatchObject({ status: 'touching', distance_mm: 0 });
    const overlap = success(await check('distanceBlock', at(8)));
    expect(overlap).toMatchObject({ status: 'overlap', distance_mm: 0 });
    expect(overlap.volume_mm3).toBeCloseTo(200, 5);
    expect(success(await check('distanceSmall', still))).toMatchObject({ status: 'overlap', distance_mm: 0 });
    expect(success(await check('distanceBlock', still)).volume_mm3).toBeCloseTo(1000, 5);
  });

  it('uses the rotated solid and returns both points in the first solid frame', async () => {
    const rotated = success(await check('distanceBar', at(0, 11, 90)));
    expect(rotated.distance_mm).toBeCloseTo(1, 6);
    expect(rotated.pointA[1]).toBeCloseTo(5, 6);
    expect(rotated.pointB[1]).toBeCloseTo(6, 6);
    const a: Pose = { position: [100, -40, 30], rotation: [0, 0, 90] };
    const b: Pose = { position: [100, -28, 30], rotation: [0, 0, 90] };
    const local = success(await check('distanceBlock', b, 'distanceBlock', a));
    expect(local.distance_mm).toBeCloseTo(2, 6);
    expect(local.pointA[0]).toBeCloseTo(5, 6);
    expect(local.pointB[0]).toBeCloseTo(7, 6);
    expect(toWorld(a, local.pointA)[1]).toBeCloseTo(-35, 6);
    expect(toWorld(a, local.pointB)[1]).toBeCloseTo(-33, 6);
  });

  it('measures the actual gap inside a bore even though the bounding boxes overlap', async () => {
    const result = success(await check('distanceRod', still, 'distanceRing'));
    expect(result.status).toBe('separated');
    expect(result.distance_mm).toBeCloseTo(2, 6);
  });

  it('does not consume cached shapes or alter existing interference queries', async () => {
    await check('distanceBlock', at(0, 11, 90));
    expect(success(await check('distanceBlock', at(12))).distance_mm).toBeCloseTo(2, 6);
    const [interference] = await localKernel.interference(shapes, {}, [{ a: 'distanceBlock', b: 'distanceBlock', move: relativeMove(still, at(8)) }]);
    expect(interference.volume_mm3).toBeCloseTo(200, 5);
  });

  it('names an unbuildable shape without turning failure into zero distance or stopping the batch', async () => {
    const results = await localKernel.distance(shapes, {}, [
      { a: 'distanceBlock', b: 'distanceBad', move: relativeMove(still, still) },
      { a: 'distanceBlock', b: 'distanceBlock', move: relativeMove(still, at(12)) },
    ]);
    expect(results[0]).toMatchObject({ status: 'failed', shape: 'distanceBad' });
    expect(results[0]).not.toHaveProperty('distance_mm');
    expect(results[0]).not.toHaveProperty('pointA');
    if (results[0].status === 'failed') expect(results[0].error).toMatch(/needs a body/);
    expect(success(results[1]).distance_mm).toBeCloseTo(2, 6);
  });
});
