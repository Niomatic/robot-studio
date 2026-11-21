import { round } from '@core/math';
import { orientation, ringsIntersect } from '@core/geometry2d/rings';
import { MAX_SPLINE_POINTS, splineProblem } from '@core/geometry2d/spline';
import type { Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';

function twiceArea(points: Vec2[]) {
  const [ox, oy] = points[0];
  return points.reduce((sum, [x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    return sum + (x - ox) * (v - oy) - (y - oy) * (u - ox);
  }, 0);
}

/** Validate at closure and after committed dimension/handle edits, outside the pointer-move loop. */
export function polygonProblem(points: Vec2[]): string | null {
  if (points.length < 3) return 'Place at least three vertices before closing the profile.';
  if (new Set(points.map((p) => p.join(','))).size !== points.length) return 'Two vertices coincide. Move or remove one.';
  for (let i = 0; i < points.length; i++) {
    const a = points[(i + points.length - 1) % points.length], b = points[i], c = points[(i + 1) % points.length];
    if (!orientation(a, b, c) && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) return 'The outline doubles back. Move a vertex to separate the edges.';
  }
  if (ringsIntersect(points)) return 'The outline crosses or touches itself. Move a vertex or undo the last point.';
  return Math.abs(twiceArea(points)) < 1e-9 ? 'The profile must enclose an area.' : null;
}

export type PointChain = 'polygon' | 'spline';
export const isPointChain = (kind: Sketch['type'] | null): kind is PointChain => kind === 'polygon' || kind === 'spline';

export function sketchProblem(profile: Sketch | null): string | null {
  if (profile?.type === 'spline') return splineProblem(profile.points);
  return profile?.type === 'polygon' ? polygonProblem(profile.points) : null;
}

/** Points and the optional local origin are in millimetres on the sketch plane. */
export function sketchFromPoints(kind: Sketch['type'], points: Vec2[], origin: Vec2 = [0, 0]): Sketch | null {
  if (kind === 'spline') return points.length >= 3 ? { type: kind, points, at: origin } : null;
  if (kind === 'polygon') {
    if (points.length < 3) return null;
    return Math.abs(twiceArea(points)) < 1e-9 ? null : { type: kind, points, at: origin };
  }
  if (points.length < 2) return null;
  const [a, b] = points;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (kind === 'circle') {
    const radius = round(Math.hypot(dx, dy), 5);
    return radius > 0 ? { type: kind, radius, at: [round(a[0] + origin[0], 5), round(a[1] + origin[1], 5)] } : null;
  }
  const width = round(Math.abs(dx), 5), height = round(Math.abs(dy), 5);
  if (!width || !height) return null;
  return {
    type: kind, width, height,
    at: [round(origin[0] + (a[0] + b[0]) / 2, 6), round(origin[1] + (a[1] + b[1]) / 2, 6)],
  };
}

type SketchStep = { points: Vec2[] } | { profile: Sketch } | { error: string };

export type PointMode = 'coordinates' | 'offset' | 'polar' | 'radius';

/** Polar angles are measured counterclockwise from the first axis of the sketch plane. */
export function enteredPoint(mode: PointMode, first: number, second: number, from: Vec2): Vec2 {
  if (mode === 'coordinates') return [first, second];
  if (mode === 'offset') return [round(from[0] + first, 5), round(from[1] + second, 5)];
  const angle = mode === 'radius' ? 0 : second * Math.PI / 180;
  return [round(from[0] + first * Math.cos(angle), 5), round(from[1] + first * Math.sin(angle), 5)];
}

export function closePointChain(kind: PointChain, points: Vec2[]): SketchStep {
  const profile: Sketch = { type: kind, points, at: [0, 0] };
  const error = sketchProblem(profile);
  return error ? { error } : { profile };
}

/** Entering a point by dimension and clicking on the sheet advance the same outline. */
export function addSketchPoint(kind: Sketch['type'], points: Vec2[], point: Vec2, closeDistance = 0): SketchStep {
  if (!point.every(Number.isFinite)) return { error: 'Enter finite coordinates for this point.' };
  if (isPointChain(kind) && points.length >= 3 && Math.hypot(point[0] - points[0][0], point[1] - points[0][1]) <= closeDistance) return closePointChain(kind, points);
  if (points.some(([x, y]) => x === point[0] && y === point[1])) return { error: 'Choose a different point.' };
  if (!points.length || isPointChain(kind)) {
    const limit = kind === 'spline' ? MAX_SPLINE_POINTS : 4000;
    return points.length < limit ? { points: [...points, point] } : { error: `Close the profile at the ${limit.toLocaleString('en-US')}-point limit.` };
  }
  const profile = sketchFromPoints(kind, [...points, point]);
  return profile ? { profile } : { error: kind === 'circle' ? 'Choose a positive radius.' : 'The rectangle needs both a width and a height.' };
}
