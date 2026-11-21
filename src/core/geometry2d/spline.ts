import type { Vec2 } from '../types';
import { ringsIntersect } from './rings';

export const MAX_SPLINE_POINTS = 4000;
type Cubic = { start: Vec2; c1: Vec2; c2: Vec2; end: Vec2 };
const secondDifference = (a: Vec2, b: Vec2, c: Vec2) => Math.hypot(c[0] - b[0] - (b[0] - a[0]), c[1] - b[1] - (b[1] - a[1]));

/** Interpolating Catmull–Rom spans, written as cubic Béziers so CAD and the canvas use identical curves. */
export function splineSegments(points: Vec2[], closed = true): Cubic[] {
  const n = points.length;
  if (n < 2 || closed && n < 3) return [];
  const at = (i: number) => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  const pole = (p: Vec2, next: Vec2, prev: Vec2): Vec2 =>
    [p[0] + (next[0] - prev[0]) / 6, p[1] + (next[1] - prev[1]) / 6];
  return Array.from({ length: closed ? n : n - 1 }, (_, i) => {
    const start = at(i), end = at(i + 1);
    return { start, end, c1: pole(start, end, at(i - 1)), c2: pole(end, start, at(i + 2)) };
  });
}

/** A closed polyline for flatness tests and hit detection. Editable and exported geometry retains its exact spans. */
export function sampleSpline(points: Vec2[], tolerance = .02): Vec2[] {
  const out: Vec2[] = [];
  for (const { start, c1, c2, end } of splineSegments(points)) {
    // Linear interpolation error is bounded by max |B''| / (8 n²).
    const curvature = Math.max(secondDifference(start, c1, c2), secondDifference(c1, c2, end));
    const steps = Math.max(1, Math.min(128, Math.ceil(Math.sqrt(.75 * curvature / tolerance))));
    for (let i = 0; i < steps; i++) {
      const t = i / steps, u = 1 - t;
      const b0 = u ** 3, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t ** 3;
      out.push([b0 * start[0] + b1 * c1[0] + b2 * c2[0] + b3 * end[0], b0 * start[1] + b1 * c1[1] + b2 * c2[1] + b3 * end[1]]);
    }
  }
  return out;
}

export function splineProblem(points: Vec2[]): string | null {
  if (points.length < 3) return 'Place at least three fit points before closing the spline.';
  if (points.length > MAX_SPLINE_POINTS) return 'A spline supports up to 4,000 fit points.';
  if (points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) return 'Fit points need finite coordinates.';
  if (new Set(points.map((p) => p.join(','))).size !== points.length) return 'Two fit points coincide. Move or remove one.';
  const [ox, oy] = points[0];
  const extent = points.reduce((size, [x, y]) => Math.max(size, Math.abs(x - ox), Math.abs(y - oy)), 0);
  const ring = sampleSpline(points, Math.max(1e-7, extent * .0002));
  if (ringsIntersect(ring)) return 'The spline crosses or touches itself. Move a fit point.';
  const twiceArea = ring.reduce((sum, [x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return sum + (x - ox) * (v - oy) - (y - oy) * (u - ox);
  }, 0);
  return Number.isFinite(twiceArea) && Math.abs(twiceArea) > 1e-9 ? null : 'The spline must enclose an area.';
}
