import type { Vec2 } from '../types';

const EPS = 1e-9;
export const orientation = (a: Vec2, b: Vec2, c: Vec2) => {
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const tolerance = EPS * Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
  return Math.abs(cross) <= tolerance ? 0 : Math.sign(cross);
};
export const onSegment = (p: Vec2, a: Vec2, b: Vec2) => orientation(a, b, p) === 0 && p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;
export const segmentsIntersect = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
  const abC = orientation(a, b, c), abD = orientation(a, b, d), cdA = orientation(c, d, a), cdB = orientation(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0 || !abC && onSegment(c, a, b) || !abD && onSegment(d, a, b) || !cdA && onSegment(a, c, d) || !cdB && onSegment(b, c, d);
};
export const ringEdges = (ring: Vec2[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as [Vec2, Vec2]);

/** A sweep along X. Adjacent edges in the same closed ring share their corner by design. */
export function ringsIntersect(a: Vec2[], b = a): boolean {
  const self = a === b;
  const segments = [a, ...(self ? [] : [b])].flatMap((ring, group) => ringEdges(ring).map(([start, end], index) => ({
    start, end, index, group, minX: Math.min(start[0], end[0]), maxX: Math.max(start[0], end[0]), minY: Math.min(start[1], end[1]), maxY: Math.max(start[1], end[1]),
  }))).sort((x, y) => x.minX - y.minX);
  let active: typeof segments = [];
  for (const segment of segments) {
    active = active.filter((other) => other.maxX + EPS >= segment.minX);
    for (const other of active) {
      if (!self && segment.group === other.group || self && (Math.abs(segment.index - other.index) === 1 || Math.abs(segment.index - other.index) === a.length - 1)) continue;
      if (other.maxY + EPS < segment.minY || segment.maxY + EPS < other.minY) continue;
      if (segmentsIntersect(segment.start, segment.end, other.start, other.end)) return true;
    }
    active.push(segment);
  }
  return false;
}
