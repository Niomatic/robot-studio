import type { PcbTrace, Vec2 } from './types';

/** Project a raw click onto this trace, preserving physical vertices exactly when clamped. */
export function pcbTraceAnchor(trace: PcbTrace, at: Vec2): Vec2 {
  if (!trace.points.length) throw new Error('A PCB trace needs at least one point to anchor a route.');
  if (!at.every(Number.isFinite)) throw new Error('PCB route anchor coordinates must be finite.');
  let nearest = trace.points[0], distance = Infinity;
  for (let i = 0; i < trace.points.length - 1; i++) {
    const a = trace.points[i], b = trace.points[i + 1], dx = b[0] - a[0], dy = b[1] - a[1];
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / lengthSquared)) : 0;
    const point: Vec2 = t === 0 ? a : t === 1 ? b : [a[0] + t * dx, a[1] + t * dy];
    const squaredDistance = (point[0] - at[0]) ** 2 + (point[1] - at[1]) ** 2;
    if (squaredDistance < distance) { nearest = point; distance = squaredDistance; }
  }
  return [nearest[0], nearest[1]];
}

/** Snap only a free cursor position; pads, vias and existing copper use their actual coordinates. */
export function snapPcbPoint(at: Vec2, grid: number): Vec2 {
  if (!at.every(Number.isFinite) || !Number.isFinite(grid) || grid <= 0) throw new Error('PCB cursor snapping needs finite coordinates and a positive finite grid.');
  const snapped = at.map((value) => Math.round(value / grid) * grid || 0) as Vec2;
  if (!snapped.every(Number.isFinite)) throw new Error('PCB cursor grid is too small for these coordinates.');
  return snapped;
}
