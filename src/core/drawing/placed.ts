import type { Vec2, Vec3 } from '../types';
import type { Curve2, ViewLines, ViewRequest } from './types';
import type { ViewId } from './views';

/**
 * One view in its place on the sheet: how a point of the view's own plane — mm of the part, as the kernel projects it —
 * or of the part itself lands on the sheet, and back.
 */
export interface Placed {
  id: ViewId;
  request: ViewRequest;
  lines: ViewLines;
  scale: number;
  /** The lower-left corner of the part in the view's plane, and where it stands on the sheet. */
  corner: Vec2;
  at: Vec2;
  /** The part's extent in the view's plane, mm of the part. */
  size: Vec2;
  right: Vec3;
  up: Vec3;
  onSheet(p: Vec2): Vec2;
  ofSheet(s: Vec2): Vec2;
  /** A point of the part, in the view's plane. */
  inPlane(p: Vec3): Vec2;
  ofPart(p: Vec3): Vec2;
  /** The part's box on the sheet. */
  box: { x0: number; y0: number; x1: number; y1: number };
}

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit3 = (a: Vec3): Vec3 => a.map((n) => n / Math.hypot(...a)) as Vec3;

export function place(id: ViewId, request: ViewRequest, lines: ViewLines, corner: Vec2, size: Vec2, at: Vec2, scale: number): Placed {
  const right = unit3(request.right);
  const up = cross(unit3(request.out), right);
  const onSheet = (p: Vec2): Vec2 => [at[0] + (p[0] - corner[0]) * scale, at[1] + (p[1] - corner[1]) * scale];
  const inPlane = (p: Vec3): Vec2 => [dot(p, right), dot(p, up)];
  return {
    id,
    request,
    lines,
    scale,
    corner,
    at,
    size,
    right,
    up,
    onSheet,
    ofSheet: (s) => [corner[0] + (s[0] - at[0]) / scale, corner[1] + (s[1] - at[1]) / scale],
    inPlane,
    ofPart: (p) => onSheet(inPlane(p)),
    box: { x0: at[0], y0: at[1], x1: at[0] + size[0] * scale, y1: at[1] + size[1] * scale },
  };
}

// ───────────── whether a point still lies on what a view shows ─────────────

const near = (a: Vec2, b: Vec2, tol: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

function onSegment(p: Vec2, a: Vec2, b: Vec2, tol: number): boolean {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return near(p, [a[0] + t * dx, a[1] + t * dy], tol);
}

/** Whether a point of a view's plane is a point of its geometry: on a line or an arc, or the centre of an arc. */
export function onGeometry(p: Vec2, curves: Curve2[], tol = 0.02): boolean {
  return curves.some((c) => {
    if (c.kind === 'line') return onSegment(p, c.a, c.b, tol);
    if (c.kind === 'poly') return c.points.some((q, i) => i > 0 && onSegment(p, c.points[i - 1], q, tol));
    if (near(p, c.c, tol)) return true;
    const d = Math.hypot(p[0] - c.c[0], p[1] - c.c[1]);
    if (Math.abs(d - c.r) > tol) return false;
    if (c.to - c.from >= 359.99) return true;
    const angle = ((Math.atan2(p[1] - c.c[1], p[0] - c.c[0]) * 180) / Math.PI + 360) % 360;
    const from = ((c.from % 360) + 360) % 360;
    const sweep = c.to - c.from;
    return ((angle - from + 360) % 360) <= sweep + (tol / Math.max(c.r, 1e-6)) * (180 / Math.PI);
  });
}
