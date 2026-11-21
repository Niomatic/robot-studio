import { describe, expect, it } from 'vitest';
import { sampleSpline, splineProblem, splineSegments } from '@core/geometry2d/spline';
import { packProject } from '@core/package/pack';
import { unpackProject } from '@core/package/unpack';
import { createProject, normalizeProject } from '@core/project';
import { normalizeFeatures, type Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { localKernel } from './Kernel';

const points: Vec2[] = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
const profile: Sketch = { type: 'spline', points, at: [15, 3] };
// Green's theorem for the four cubic spans through (+/-4, +/-4).
const area = 16 * 82 / 15;

describe('closed interpolating spline sketches', () => {
  it('interpolates each fit point with a continuous tangent, including at closure', () => {
    const spans = splineSegments(points);
    expect(spans.map((span) => span.start)).toEqual(points);
    spans.forEach((span, i) => {
      const next = spans[(i + 1) % spans.length];
      expect(span.end).toEqual(next.start);
      for (const k of [0, 1]) expect(span.end[k] - span.c2[k]).toBeCloseTo(next.c1[k] - next.start[k], 12);
    });
    expect(splineSegments(points.slice(0, 2), false)).toHaveLength(1);
    expect(Math.max(...sampleSpline(points, .001).map(([x]) => x))).toBeCloseTo(5, 2);
  });

  it('rejects open, repeated, degenerate and self-intersecting profiles', () => {
    for (const bad of [points.slice(0, 2), [...points, points[0]], [[0, 0], [4, 0], [12, 0]], [points[0], points[2], points[1], points[3]]] as Vec2[][]) {
      expect(splineProblem(bad)).toBeTruthy();
      expect(() => normalizeFeatures([{ op: 'extrude', sketch: { type: 'spline', points: bad }, height: 1 }])).toThrow(/features\[0\]/);
    }
    expect(splineProblem(points)).toBeNull();
  });

  it('also checks the exact spline wire inside the kernel', async () => {
    const crossing: Sketch = { type: 'spline', points: [points[0], points[2], points[1], points[3]] };
    await expect(localKernel.build([{ op: 'extrude', sketch: crossing, height: 2 }], {})).rejects.toThrow(/features\[0\].*spline/);
  });

  it('reopens the editable profile, extrudes exact curved walls and keeps those curves in STEP', async () => {
    const project = createProject();
    project.customModules.push({ id: 'test.spline', name: 'Spline plate', category: 'custom', domain: 'mechanical', specs: {},
      geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 6] } }] }, solid: { features: [{ op: 'extrude', sketch: profile, height: 6 }] } });
    const pkg = packProject({ project, library: [], generator: 'test' });
    const features = normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project).customModules[0].solid!.features;
    expect(features[0]).toMatchObject({ sketch: profile });
    const { derived, topology } = await localKernel.snapshot(features, {}, true);
    expect(derived.volume_mm3).toBeCloseTo(area * 6, 1);
    expect(derived.centerOfMass).toEqual([15, 3, 3]);
    expect(topology.faces.filter((face) => face.kind !== 'plane')).toHaveLength(4);
    expect(topology.faceOwners?.every((owners) => owners[0][0] === 0)).toBe(true);
    const bytes = await localKernel.exportAs(features, {}, 'step');
    const rebuilt = await localKernel.build([{ op: 'step', asset: 'saved.step' }], { 'saved.step': bytes });
    expect(rebuilt.derived.volume_mm3).toBeCloseTo(derived.volume_mm3, 1);
  });

  it('uses the same curved boundary for a through cut, a revolved solid, and a flat cutting outline', async () => {
    const features = normalizeFeatures([
      { op: 'box', size: [60, 40, 6], center: [0, 0, 3] },
      { op: 'extrude', sketch: profile, mode: 'cut', height: 6 },
    ]);
    expect((await localKernel.build(features, {})).derived.volume_mm3).toBeCloseTo((60 * 40 - area) * 6, 1);
    const sheet = await localKernel.drawing(features, {}, [{ id: 'outline', out: [0, 0, 1], right: [1, 0, 0], hidden: false, cutAt: 3 }]);
    expect(sheet.views[0].cut).toHaveLength(2);
    expect(sheet.views[0].cut?.flat().some((edge) => edge.kind === 'poly')).toBe(true);
    const turned = await localKernel.build([{ op: 'revolve', sketch: profile }], {});
    expect(turned.derived.volume_mm3).toBeCloseTo(area * 2 * Math.PI * 15, 1);
  });
});
