import { expect, it } from 'vitest';
import type { Sketch } from '@core/solid';
import { dimensionedPoint, fitSketch, gridSpacing, handlesOf, reshape, splinePath } from './sketchGeometry';
import { inSketchPlane, onSketchPlane, profileRing } from './modelProfile';

it('fits an off-origin profile in the centre of the actual viewport with positive sketch Y up', () => {
  const profile: Sketch = { type: 'circle', radius: 10, at: [130, -40] };
  const { x, y, k } = fitSketch(profile, 600, 300);
  expect(x + 130 * k).toBeCloseTo(300);
  expect(y + 40 * k).toBeCloseTo(150);
  expect(10 * k).toBeLessThan(150);
  expect(fitSketch(null, 600, 300)).toMatchObject({ x: 300, y: 150 });
});

it('fits a projected stock outline and the new profile together', () => {
  const profile: Sketch = { type: 'rect', width: 10, height: 10, at: [35, 15] };
  const { x, y, k } = fitSketch(profile, 900, 600, { min: [-180, -60], max: [-60, 0], path: '' });
  expect(x - 180 * k).toBeGreaterThan(0);
  expect(x + 40 * k).toBeLessThan(900);
  expect(y - 20 * k).toBeGreaterThan(0);
  expect(y + 60 * k).toBeLessThan(600);
});

it('frames a typed first point far from the datum and includes the unfinished outline in Fit', () => {
  const first = fitSketch(null, 700, 500, undefined, [[1000, -1000]]);
  expect(first.x + 1000 * first.k).toBeCloseTo(350);
  expect(first.y + 1000 * first.k).toBeCloseTo(250);
  expect(first.k).toBe(fitSketch(null, 700, 500).k);
  const path = fitSketch(null, 700, 500, undefined, [[1000, -1000], [1050, -980]]);
  expect(path.x + 1050 * path.k).toBeLessThan(700);
  expect(path.y + 980 * path.k).toBeGreaterThan(0);
});

it('keeps the opposite corner, clamps the fillet and preserves a translated polygon origin when dragging', () => {
  const rect: Sketch = { type: 'rect', width: 12, height: 10, radius: 4, at: [10, -8] };
  expect(reshape(rect, 2, [8, -9])).toEqual({ type: 'rect', width: 4, height: 4, radius: 2, at: [6, -11] });
  expect(reshape(rect, 4, [3, 5])).toEqual({ ...rect, at: [3, 5] });
  const polygon: Sketch = { type: 'polygon', at: [20, -5], points: [[0, 0], [6, 0], [0, 8]] };
  expect(handlesOf(polygon)).toEqual([[20, -5], [26, -5], [20, 3]]);
  expect(reshape(polygon, 1, [28, -6])).toEqual({ ...polygon, points: [[0, 0], [8, -1], [0, 8]] });
  expect(reshape(polygon, 1, [20, -5])).toBeNull();
});

it('resizes a circle using a world-space point and rejects a zero radius', () => {
  const circle: Sketch = { type: 'circle', at: [10, 6], radius: 4 };
  expect(reshape(circle, 1, [13, 10])).toEqual({ ...circle, radius: 5 });
  expect(reshape(circle, 1, [10, 6])).toBeNull();
  expect(reshape(circle, 0, [0, 0])).toEqual({ ...circle, at: [0, 0] });
  const [x, y] = dimensionedPoint('circle', [10, 6], [11, 7], .1);
  expect(Math.hypot(x - 10, y - 6)).toBeCloseTo(1.4, 5);
});

it('pulls each rectangle edge perpendicular to its fixed opposite and snaps the dimension from that edge', () => {
  const profile: Sketch = { type: 'rect', width: 10, height: 6, at: [2.03, 5.04], radius: 2 };
  expect(reshape(profile, 6, [8.361, 99], .1)).toMatchObject({ width: 11.3, height: 6, at: [2.68, 5.04] });
  expect(reshape(profile, 8, [-3.2, -99], .1)).toMatchObject({ width: 10.2, height: 6, at: [1.93, 5.04] });
  expect(reshape(profile, 5, [99, 7.2], .1)).toMatchObject({ height: .8, width: 10, radius: .4, at: [2.03, 7.64] });
  expect(reshape(profile, 7, [-99, 10.75], .1)).toMatchObject({ height: 8.7, at: [2.03, 6.39] });
});

it('draws the cubic spans through the actual handles and edits translated spline coordinates in place', () => {
  const spline: Sketch = { type: 'spline', at: [4, 7], points: [[0, 0], [6, 0], [0, 8]] };
  const handles = handlesOf(spline);
  expect(handles).toEqual([[4, 7], [10, 7], [4, 15]]);
  expect(splinePath(handles, true)).toMatch(/^M4 7C.*10 7C.*4 15C.*4 7Z$/);
  expect(splinePath(handles, false)).not.toContain('Z');
  expect(splinePath(handles, true, 1)).toMatch(/^M10 7C[^C]+4 15$/);
  expect(reshape(spline, 1, [12, 7])).toEqual({ ...spline, points: [[0, 0], [8, 0], [0, 8]] });
});

it('keeps grid steps readable across the working zoom range', () => {
  for (const k of [.00001, .05, .1, 1, 3, 8, 50, 5000]) {
    expect(gridSpacing(k) * k).toBeGreaterThanOrEqual(8);
    expect(gridSpacing(k) * k).toBeLessThanOrEqual(35);
  }
});

it('keeps editable model points on their offset workplane and the wire on rounded and spline profiles', () => {
  for (const plane of ['XY', 'YZ', 'XZ'] as const) {
    expect(inSketchPlane(plane, onSketchPlane(plane, [3, -2], 12))).toEqual([3, -2]);
  }
  expect(onSketchPlane('XZ', [3, -2], 12)).toEqual([3, 12, -2]);
  const ring = profileRing({ type: 'rect', width: 8, height: 6, radius: 2, at: [2, 3] });
  expect(ring[0][0]).toBeCloseTo(-2);
  expect(ring[0][1]).toBeCloseTo(2);
  expect(ring.every(([u, v]) => u >= -2 && u <= 6 && v >= 0 && v <= 6)).toBe(true);
  const spline: Sketch = { type: 'spline', at: [2, 3], points: [[0, 0], [5, 0], [4, 8], [-2, 3]] };
  expect(profileRing(spline)).toEqual(expect.arrayContaining(handlesOf(spline)));
});
