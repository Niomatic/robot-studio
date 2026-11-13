import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { geometryBounds } from '@core/geometry';
import { relativeMove, toWorld } from '@core/interference';
import { normalizeFeatures, type Feature } from '@core/solid';
import { moduleFeatures } from '@core/solidShape';
import type { ModuleDef, Primitive } from '@core/types';
import { localKernel } from './Kernel';

/** Runs the real Open CASCADE kernel (WebAssembly) in this thread. */
const build = async (features: Feature[]) => (await localKernel.build(normalizeFeatures(features), {})).derived;
const within = (actual: number, expected: number, tolerance = 0.002) => expect(Math.abs(actual - expected) / expected).toBeLessThan(tolerance);
const moduleOf = (primitives: Primitive[]): ModuleDef => ({ id: 't', name: 't', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives } });
const volumeOf = async (p: Primitive) => (await build(moduleFeatures(moduleOf([p])))).volume_mm3;

describe('kernel: catalog shapes as solids', () => {
  it('turns every kind of simple shape into a solid of the right volume', async () => {
    within(await volumeOf({ shape: { type: 'box', size: [10, 20, 30] } }), 6000);
    within(await volumeOf({ shape: { type: 'cylinder', radius: 5, height: 10 } }), Math.PI * 25 * 10);
    within(await volumeOf({ shape: { type: 'cylinder', radius: 6, radiusTop: 3, height: 9 } }), (Math.PI * 9 * (36 + 18 + 9)) / 3);
    within(await volumeOf({ shape: { type: 'cylinder', radius: 6, radiusTop: 0, height: 9 } }), (Math.PI * 36 * 9) / 3);
    within(await volumeOf({ shape: { type: 'tube', outerRadius: 11, innerRadius: 4, height: 7 } }), Math.PI * (121 - 16) * 7);
    within(await volumeOf({ shape: { type: 'sphere', radius: 5 } }), (4 / 3) * Math.PI * 125);
    within(await volumeOf({ shape: { type: 'extrude', points: [[0, 0], [20, 0], [20, 10], [0, 10]], height: 4, circles: [[5, 5, 2]], holes: [[[12, 2], [16, 2], [16, 6], [12, 6]]] } }), (200 - Math.PI * 4 - 16) * 4);
  });

  it('places a turned and shifted shape exactly where the drawing code does', async () => {
    const p: Primitive = { shape: { type: 'box', size: [40, 10, 4] }, position: [5, -3, 12], rotation: [90, 0, 30] };
    const d = await build(moduleFeatures(moduleOf([p])));
    const quick = geometryBounds({ primitives: [p] });
    for (let i = 0; i < 3; i++) {
      expect(d.bounds.min[i]).toBeCloseTo(quick.min[i], 2);
      expect(d.bounds.max[i]).toBeCloseTo(quick.max[i], 2);
    }
  });

  it('builds every module of the built-in catalog as one solid', async () => {
    const failed: string[] = [];
    for (const def of BUILTIN_CATALOG) {
      try {
        const d = await build(moduleFeatures(def));
        if (!(d.volume_mm3 > 0)) failed.push(`${def.id}: no volume`);
      } catch (e) {
        failed.push(`${def.id}: ${(e as Error).message}`);
      }
    }
    expect(failed).toEqual([]);
  }, 120_000);

  it('measures the inertia of a box about its centre of mass', async () => {
    const d = await build([{ op: 'box', size: [60, 40, 10], center: [100, 0, 5] }]);
    const v = 24000;
    within(d.inertia![0], (v * (40 * 40 + 10 * 10)) / 12);
    within(d.inertia![1], (v * (60 * 60 + 10 * 10)) / 12);
    within(d.inertia![2], (v * (60 * 60 + 40 * 40)) / 12);
    expect(Math.abs(d.inertia![3])).toBeLessThan(1);
    // A bar lying along the X = Y diagonal: its products of inertia are not zero.
    const bar = await build([{ op: 'box', size: [60, 4, 4] }, { op: 'rotate', angle: 45 }]);
    const [long, short] = [(960 * (60 * 60 + 16)) / 12, (960 * 32) / 12];
    within(bar.inertia![0], (long + short) / 2);
    within(bar.inertia![3], -(long - short) / 2);
  });
});

describe('kernel: interference between two solids', () => {
  const block: Feature[] = [{ op: 'box', size: [20, 20, 20] }];
  const rod: Feature[] = [{ op: 'cylinder', radius: 4, height: 40, base: [0, 0, -20] }];
  const ring: Feature[] = [
    { op: 'cylinder', radius: 11, height: 7, base: [0, 0, -3.5] },
    { op: 'cylinder', radius: 4, height: 7, base: [0, 0, -3.5], mode: 'cut' },
  ];
  const shapes = { block, rod, ring };
  const still = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] };
  const check = async (a: string, b: string, pose: typeof still, from = still) => (await localKernel.interference(shapes, {}, [{ a, b, move: relativeMove(from, pose) }]))[0];

  it('measures the shared volume and says where it is', async () => {
    const hit = await check('block', 'block', { position: [15, 0, 0], rotation: [0, 0, 0] });
    within(hit.volume_mm3, 5 * 20 * 20);
    expect(hit.center).toEqual([7.5, 0, 0]);
    expect(hit.size).toEqual([5, 20, 20]);
  });

  it('reports nothing for parts that only touch, or that are apart', async () => {
    expect((await check('block', 'block', { position: [20, 0, 0], rotation: [0, 0, 0] })).volume_mm3).toBe(0);
    expect((await check('block', 'block', { position: [50, 0, 0], rotation: [0, 0, 0] })).volume_mm3).toBe(0);
  });

  it('accepts a shaft in a bore of its own diameter, and catches one that is too thick', async () => {
    expect((await check('ring', 'rod', still)).volume_mm3).toBe(0); // where bounding boxes would cry wolf
    const thick = { ...shapes, thick: [{ op: 'cylinder', radius: 4.5, height: 40, base: [0, 0, -20] }] as Feature[] };
    const hit = (await localKernel.interference(thick, {}, [{ a: 'ring', b: 'thick', move: relativeMove(still, still) }]))[0];
    within(hit.volume_mm3, Math.PI * (4.5 * 4.5 - 16) * 7);
  });

  it('follows the relative pose of the pair, not where the pair is in the world', async () => {
    const a = { position: [100, -40, 30] as [number, number, number], rotation: [0, 0, 90] as [number, number, number] };
    const b = { position: [100, -25, 30] as [number, number, number], rotation: [0, 0, 90] as [number, number, number] }; // 15 mm along a's own X
    const hit = await check('block', 'block', b, a);
    within(hit.volume_mm3, 2000);
    expect(toWorld(a, hit.center)).toEqual([100, -32.5, 30]);
    // a rod turned to lie along X crosses the block over its whole 20 mm width
    within((await check('block', 'rod', { position: [0, 0, 0], rotation: [0, 90, 0] })).volume_mm3, Math.PI * 16 * 20);
  });

  it('names the shape that cannot be built instead of failing the whole batch', async () => {
    const bad = { ...shapes, bad: [{ op: 'fillet', radius: 2 }] as Feature[] };
    const out = await localKernel.interference(bad, {}, [
      { a: 'block', b: 'bad', move: relativeMove(still, still) },
      { a: 'block', b: 'block', move: relativeMove(still, { position: [15, 0, 0], rotation: [0, 0, 0] }) },
    ]);
    expect(out[0].error).toMatch(/needs a body/);
    within(out[1].volume_mm3, 2000);
  });
});
