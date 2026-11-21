import { round } from '@core/math';
import { splineSegments } from '@core/geometry2d/spline';
import type { Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import type { SheetPlace } from '@/ui/useSheetView';
import { sketchFromPoints } from '../sketchDraft';
import { snapDimension } from '../preview/dimensionSnap';

/** Rectangle corners run around the perimeter. The last handle moves its centre. */
export function handlesOf(profile: Sketch): Vec2[] {
  const [x, y] = profile.at ?? [0, 0];
  if (profile.type === 'circle') return [[x, y], [x + profile.radius, y]];
  if (profile.type === 'polygon' || profile.type === 'spline') return profile.points.map(([u, v]) => [x + u, y + v]);
  const w = profile.width / 2, h = profile.height / 2;
  return [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h], [x, y]];
}

/** Bottom, right, top and left edge handles follow the five original rectangle handles. */
export function rectangleEdgePoints(profile: Extract<Sketch, { type: 'rect' }>): Vec2[] {
  const [x, y] = profile.at ?? [0, 0];
  return [[x, y - profile.height / 2], [x + profile.width / 2, y], [x, y + profile.height / 2], [x - profile.width / 2, y]];
}

export function resizeSketchSide(profile: Extract<Sketch, { type: 'rect' }>, side: number, distance: number): Sketch | null {
  if (!(distance > 0)) return null;
  const horizontal = side % 2 === 1;
  const axis = horizontal ? 0 : 1;
  const original = horizontal ? profile.width : profile.height;
  const at: Vec2 = [...(profile.at ?? [0, 0])];
  at[axis] = round(at[axis] + (side === 1 || side === 2 ? 1 : -1) * (distance - original) / 2, 7);
  const width = horizontal ? distance : profile.width, height = horizontal ? profile.height : distance;
  return { ...profile, width, height, at, ...(profile.radius ? { radius: Math.min(profile.radius, width / 2, height / 2) } : {}) };
}

/** Snap a circle's radius or a rectangle's spans even when a typed anchor falls between grid lines. */
export function dimensionedPoint(kind: 'circle' | 'rect', anchor: Vec2, point: Vec2, step: number): Vec2 {
  const dx = point[0] - anchor[0], dy = point[1] - anchor[1];
  if (kind === 'rect') return [anchor[0] + snapDimension(dx, step), anchor[1] + snapDimension(dy, step)];
  const radius = Math.hypot(dx, dy);
  if (!radius) return anchor;
  const scale = snapDimension(radius, step) / radius;
  return [round(anchor[0] + dx * scale, 6), round(anchor[1] + dy * scale, 6)];
}

export function reshape(profile: Sketch, handle: number, point: Vec2, step = 0): Sketch | null {
  const origin = profile.at ?? [0, 0];
  if (profile.type === 'circle') {
    if (handle === 0) return { ...profile, at: point };
    const radius = snapDimension(Math.hypot(point[0] - origin[0], point[1] - origin[1]), step);
    return radius > 0 ? { ...profile, radius } : null;
  }
  if (profile.type === 'polygon' || profile.type === 'spline') {
    const local: Vec2 = [round(point[0] - origin[0], 5), round(point[1] - origin[1], 5)];
    return sketchFromPoints(profile.type, profile.points.map((p, i) => i === handle ? local : p), origin);
  }
  if (handle === 4) return { ...profile, at: point };
  if (handle >= 5) {
    const side = handle - 5, axis = side % 2 === 1 ? 0 : 1;
    const opposite = rectangleEdgePoints(profile)[(side + 2) % 4][axis];
    return resizeSketchSide(profile, side, snapDimension((point[axis] - opposite) * (side === 1 || side === 2 ? 1 : -1), step));
  }
  const corner = handlesOf(profile)[(handle + 2) % 4];
  const resized = sketchFromPoints('rect', [corner, dimensionedPoint('rect', corner, point, step)]);
  if (resized?.type !== 'rect') return null;
  return profile.radius ? { ...resized, radius: Math.min(profile.radius, resized.width / 2, resized.height / 2) } : resized;
}

export const SCREEN_ZOOM = { min: 0.00001, max: 5000 };

/** SVG and OCCT use the same cubic curves, including the closing segment. */
export function splinePath(points: Vec2[], closed: boolean, segment?: number): string {
  const curves = splineSegments(points, closed);
  const spans = segment === undefined ? curves : curves.slice(segment, segment + 1);
  if (!spans.length) return '';
  return 'M' + spans[0].start.join(' ') + spans.map(({ c1, c2, end }) => 'C' + [c1, c2, end].flat().join(' ')).join('')
    + (closed && segment === undefined ? 'Z' : '');
}

export type SketchReference = { path: string; min: Vec2; max: Vec2 };

export function fitSketch(profile: Sketch | null, width: number, height: number, reference?: SketchReference, inProgress: Vec2[] = []): SheetPlace {
  const points: Vec2[] = profile ? handlesOf(profile) : [];
  if (profile?.type === 'circle') {
    const [x, y] = points[0], r = profile.radius;
    points.push([x - r, y - r], [x + r, y + r]);
  }
  if (profile?.type === 'spline') {
    // A cubic remains inside its control hull, including extrema between the draggable fit points.
    for (const { c1, c2 } of splineSegments(points)) points.push(c1, c2);
  }
  if (reference) points.push(reference.min, reference.max);
  points.push(...inProgress);
  if (!points.length) points.push([-40, -32], [40, 32]);
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.max(...ys), bottom = Math.min(...ys);
  const single = right === left && top === bottom;
  const k = Math.max(SCREEN_ZOOM.min, Math.min(SCREEN_ZOOM.max, width * .7 / Math.max(single ? 80 : .001, right - left), height * .65 / Math.max(single ? 64 : .001, top - bottom)));
  return { x: width / 2 - (left + right) / 2 * k, y: height / 2 + (top + bottom) / 2 * k, k };
}

/** Grid lines stay legible at every zoom, on 1, 2 or 5 millimetre steps per decade. */
export function gridSpacing(scale: number): number {
  const target = 14 / scale;
  const decade = 10 ** Math.floor(Math.log10(target));
  const factor = target / decade;
  return (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10) * decade;
}
