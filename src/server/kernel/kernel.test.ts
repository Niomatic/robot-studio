import { describe, expect, it } from 'vitest';
import { geometryBounds } from '@core/geometry';
import { decodeMesh } from '@core/meshCodec';
import { normalizeFeatures, type Feature } from '@core/solid';
import { TEMPLATES, resolveParams } from '@core/templates';
import { localKernel } from './Kernel';

/** Runs the real Open CASCADE kernel (WebAssembly) in this thread. */
const build = async (features: Feature[], assets: Record<string, Uint8Array> = {}) => (await localKernel.build(normalizeFeatures(features), assets)).derived;

const BLOCK: Feature = { op: 'box', size: [60, 40, 10], center: [0, 0, 5] };
const within = (actual: number, expected: number, tolerance = 0.002) => expect(Math.abs(actual - expected) / expected).toBeLessThan(tolerance);

describe('kernel: building solids from features', () => {
  it('measures a plain box exactly', async () => {
    const d = await build([BLOCK]);
    expect(d.volume_mm3).toBeCloseTo(24000, 1);
    expect(d.bounds).toEqual({ min: [-30, -20, 0], max: [30, 20, 10] });
    expect(d.centerOfMass).toEqual([0, 0, 5]);
  });

  it('drills through holes and blind holes', async () => {
    within((await build([BLOCK, { op: 'hole', diameter: 8, at: [10, 0, 10] }])).volume_mm3, 24000 - Math.PI * 16 * 10);
    within((await build([BLOCK, { op: 'hole', diameter: 8, at: [10, 0, 10], depth: 4 }])).volume_mm3, 24000 - Math.PI * 16 * 4);
    // a hole along X goes through the 60 mm length
    within((await build([BLOCK, { op: 'hole', diameter: 4, at: [0, 0, 5], axis: [1, 0, 0] }])).volume_mm3, 24000 - Math.PI * 4 * 60);
  });

  it('cuts real counterbores and countersinks from the selected entry face', async () => {
    const diameter = 4;
    const shaft = Math.PI * (diameter / 2) ** 2;
    const bore = await build([BLOCK, { op: 'hole', diameter, at: [10, 0, 10], depth: 7, profile: { type: 'counterbore', diameter: 8, depth: 3 } }]);
    expect(bore.volume_mm3).toBeCloseTo(24000 - shaft * 7 - 3 * Math.PI * (4 ** 2 - 2 ** 2), 2);

    const sink = await build([BLOCK, { op: 'hole', diameter, at: [-30, 0, 5], axis: [1, 0, 0], profile: { type: 'countersink', diameter: 8, angle: 90 } }]);
    const extra = Math.PI * 2 * ((4 ** 2 + 4 * 2 + 2 ** 2) / 3 - 2 ** 2);
    expect(sink.volume_mm3).toBeCloseTo(24000 - shaft * 60 - extra, 2);
    expect(sink.bounds).toEqual({ min: [-30, -20, 0], max: [30, 20, 10] });
  });

  it('validates hole profiles and uses the metric thread’s nominal bore', async () => {
    const hole = { op: 'hole', diameter: 3, at: [10, 0, 10], depth: 5 } as const;
    const profile = { type: 'tapped', thread: 'm3x0.5', depth: 4 } as const;
    const features = normalizeFeatures([BLOCK, { ...hole, profile }]);
    expect(features[1]).toMatchObject({ profile: { type: 'tapped', thread: 'M3', depth: 4 } });
    expect((await build(features)).volume_mm3).toBeCloseTo(24000 - Math.PI * 1.5 ** 2 * 5, 2);
    expect(() => normalizeFeatures([{ ...hole, diameter: 2.5, profile }])).toThrow(/nominal diameter/);
    expect(() => normalizeFeatures([{ ...hole, profile: { ...profile, depth: 6 } }])).toThrow(/deeper than the bore/);
    expect(() => normalizeFeatures([{ ...hole, profile: { type: 'counterbore', diameter: 6, depth: 6 } }])).toThrow(/recess must fit/);
    expect(() => normalizeFeatures([{ ...hole, profile: { type: 'countersink', diameter: 6, angle: 180 } }])).toThrow(/less than 180/);
  });

  it('fillets and chamfers the selected edges only', async () => {
    const r = 3;
    const corners = 4 * (r * r - (Math.PI * r * r) / 4) * 10; // material removed at four vertical edges
    within((await build([BLOCK, { op: 'fillet', radius: r, edges: { direction: 'Z' } }])).volume_mm3, 24000 - corners);
    const topPerimeter = 2 * (60 + 40);
    within((await build([BLOCK, { op: 'chamfer', distance: 1, edges: { plane: 'XY', at: 10 } }])).volume_mm3, 24000 - 0.5 * topPerimeter, 0.001);
    // one edge picked by a point on it
    within((await build([BLOCK, { op: 'fillet', radius: r, edges: { direction: 'Z', near: [30, 20, 5] } }])).volume_mm3, 24000 - corners / 4);
  });

  it('extrudes every plane toward its positive axis', async () => {
    const sketch = { type: 'rect', width: 20, height: 10 } as const;
    expect((await build([{ op: 'extrude', sketch, height: 4, offset: 2 }])).bounds).toEqual({ min: [-10, -5, 2], max: [10, 5, 6] });
    expect((await build([{ op: 'extrude', sketch, height: 30, plane: 'XZ', offset: 5 }])).bounds).toEqual({ min: [-10, 5, -5], max: [10, 35, 5] });
    expect((await build([{ op: 'extrude', sketch, height: 4, plane: 'YZ', offset: 2 }])).bounds).toEqual({ min: [2, -10, -5], max: [6, 10, 5] });
  });

  it('adds, cuts and intersects shapes', async () => {
    const boss: Feature = { op: 'cylinder', radius: 5, height: 6, base: [0, 0, 10] };
    within((await build([BLOCK, boss])).volume_mm3, 24000 + Math.PI * 25 * 6);
    const pocket: Feature = { op: 'extrude', sketch: { type: 'rect', width: 20, height: 10, at: [-10, 0] }, height: 3, offset: 7, mode: 'cut' };
    within((await build([BLOCK, pocket])).volume_mm3, 24000 - 20 * 10 * 3);
    within((await build([BLOCK, { op: 'box', size: [10, 10, 100], mode: 'intersect' }])).volume_mm3, 10 * 10 * 10);
  });

  it('revolves a profile and shells a body', async () => {
    const ring: Feature = { op: 'revolve', sketch: { type: 'rect', width: 5, height: 20, at: [7.5, 0] } };
    within((await build([ring])).volume_mm3, Math.PI * (100 - 25) * 20);
    const cup: Feature[] = [{ op: 'box', size: [40, 40, 40] }, { op: 'shell', thickness: 2, open: 'XY', at: 20 }];
    within((await build(cup)).volume_mm3, 40 ** 3 - 36 * 36 * 38);
  });

  it('moves and turns the body', async () => {
    const d = await build([BLOCK, { op: 'rotate', angle: 90, axis: [0, 0, 1] }, { op: 'translate', by: [100, 0, 0] }]);
    expect(d.bounds).toEqual({ min: [80, -30, 0], max: [120, 30, 10] });
  });

  it('says which feature failed, in words', async () => {
    await expect(build([BLOCK, { op: 'fillet', radius: 30, edges: { direction: 'Z' } }])).rejects.toThrow(/features\[1\] \(fillet\)/);
    await expect(build([{ op: 'hole', diameter: 3, at: [0, 0, 0] }])).rejects.toThrow(/needs a body/);
    expect(() => normalizeFeatures([{ op: 'box', size: [1, 0, 1] }])).toThrow(/features\[0\]: size/);
    expect(() => normalizeFeatures([{ op: 'warp' }])).toThrow(/unknown op "warp"/);
  });
});

describe('kernel: parametric templates', () => {
  // Every template describes its part twice: quick primitives for the pure core, and
  // features for the kernel. The two must be the same part.
  for (const template of TEMPLATES.filter((t) => t.build(resolveParams(t), '#888888').features)) {
    it(`${template.id}: the solid matches the quick shape`, async () => {
      const built = template.build(resolveParams(template), '#888888');
      const solid = await build(built.features!);
      const quick = geometryBounds(built.geometry);
      for (const side of ['min', 'max'] as const) {
        for (let axis = 0; axis < 3; axis++) expect(Math.abs(solid.bounds[side][axis] - quick[side][axis])).toBeLessThan(0.6);
      }
      // fillets and chamfers move the volume a little away from the plain formula
      within(solid.volume_mm3, built.volume!, 0.04);
    });
  }
});

describe('kernel: meshes and files', () => {
  const part: Feature[] = [BLOCK, { op: 'fillet', radius: 3, edges: { direction: 'Z' } }, { op: 'hole', diameter: 8, at: [10, 0, 10] }];

  it('produces a display mesh with feature edges', async () => {
    const { mesh, derived } = await localKernel.build(part, {});
    const m = decodeMesh(mesh);
    expect(m.indices.length).toBe(derived.triangles * 3);
    expect(m.positions.length).toBe(m.normals.length);
    expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
    expect(m.edges.length % 6).toBe(0);
    expect(m.edges.length).toBeGreaterThan(0);
  });

  it('writes STEP that reads back as the same solid, and binary STL', async () => {
    const original = (await localKernel.build(part, {})).derived;
    const step = await localKernel.exportAs(part, {}, 'step');
    expect(new TextDecoder().decode(step.slice(0, 13))).toBe('ISO-10303-21;');
    const asset = `${'a'.repeat(16)}.step`;
    const back = await build([{ op: 'step', asset }], { [asset]: step });
    within(back.volume_mm3, original.volume_mm3, 1e-6);

    const stl = await localKernel.exportAs(part, {}, 'stl');
    const triangles = new DataView(stl.buffer, stl.byteOffset).getUint32(80, true);
    expect(stl.byteLength).toBe(84 + 50 * triangles);
  });
});
