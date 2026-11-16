import type { Vec2 } from './types';

export interface PcbPolygon { outer: Vec2[]; holes: Vec2[][] }
const EPS = 1e-9;
const same = (a: Vec2, b: Vec2) => a[0] === b[0] && a[1] === b[1];
const cross = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const orientation = (a: Vec2, b: Vec2, c: Vec2) => {
  const value = cross(a, b, c), tolerance = EPS * Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
  return Math.abs(value) <= tolerance ? 0 : Math.sign(value);
};
const onSegment = (p: Vec2, a: Vec2, b: Vec2) => orientation(a, b, p) === 0 && p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;
const intersects = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
  const abC = orientation(a, b, c), abD = orientation(a, b, d), cdA = orientation(c, d, a), cdB = orientation(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0 || !abC && onSegment(c, a, b) || !abD && onSegment(d, a, b) || !cdA && onSegment(a, c, d) || !cdB && onSegment(b, c, d);
};
const edges = (ring: Vec2[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as [Vec2, Vec2]);

function ringsIntersect(a: Vec2[], b = a): boolean {
  const self = a === b;
  const segments = [a, ...(self ? [] : [b])].flatMap((ring, group) => edges(ring).map(([start, end], index) => ({ start, end, index, group, minX: Math.min(start[0], end[0]), maxX: Math.max(start[0], end[0]), minY: Math.min(start[1], end[1]), maxY: Math.max(start[1], end[1]) }))).sort((x, y) => x.minX - y.minX);
  let active: typeof segments = [];
  for (const segment of segments) {
    active = active.filter((other) => other.maxX + EPS >= segment.minX);
    for (const other of active) {
      if (!self && segment.group === other.group || self && (Math.abs(segment.index - other.index) === 1 || Math.abs(segment.index - other.index) === a.length - 1)) continue;
      if (other.maxY + EPS < segment.minY || segment.maxY + EPS < other.minY) continue;
      if (intersects(segment.start, segment.end, other.start, other.end)) return true;
    }
    active.push(segment);
  }
  return false;
}

/** -1 outside, 0 on the boundary, 1 inside. */
function inRing(point: Vec2, ring: Vec2[]): number {
  let inside = false;
  for (const [a, b] of edges(ring)) {
    if (onSegment(point, a, b)) return 0;
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? 1 : -1;
}

function normalizeRing(value: unknown, label: string, positive: boolean, bounds?: { width: number; height: number }): Vec2[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 8193) throw new Error(`${label} needs 3–8192 vertices.`);
  const ring: Vec2[] = value.map((point) => {
    if (!Array.isArray(point) || point.length !== 2 || !point.every((at) => typeof at === 'number' && Number.isFinite(at) && Math.abs(at) <= 100000)) throw new Error(`${label} needs finite [x,y] millimetre vertices.`);
    if (bounds && (point[0] < 0 || point[1] < 0 || point[0] > bounds.width || point[1] > bounds.height)) throw new Error(`${label} must remain inside the board outline.`);
    return [point[0], point[1]];
  });
  if (same(ring[0], ring[ring.length - 1])) ring.pop();
  if (ring.length < 3 || ring.length > 8192 || new Set(ring.map((point) => `${point[0]},${point[1]}`)).size !== ring.length) throw new Error(`${label} has repeated vertices or too few distinct vertices.`);
  const area = ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0);
  if (Math.abs(area) <= EPS) throw new Error(`${label} must enclose a nonzero area.`);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
    if (!orientation(a, b, c) && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) throw new Error(`${label} doubles back on itself.`);
  }
  if (ringsIntersect(ring)) throw new Error(`${label} must not cross or touch itself.`);
  return (area > 0) === positive ? ring : [ring[0], ...ring.slice(1).reverse()];
}

/** Explicit rings avoid ambiguous self-crossing outlines and cutouts touching the boundary. */
export function normalizePcbPolygon(value: unknown, bounds?: { width: number; height: number }): PcbPolygon {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => key !== 'outer' && key !== 'holes')) throw new Error('PCB polygon needs outer and holes rings only.');
  const input = value as { outer?: unknown; holes?: unknown };
  const outer = normalizeRing(input.outer, 'Polygon boundary', true, bounds);
  if (input.holes !== undefined && (!Array.isArray(input.holes) || input.holes.length > 256)) throw new Error('Polygon cutouts must be a list of at most 256 rings.');
  const holes = ((input.holes ?? []) as unknown[]).map((ring) => normalizeRing(ring, 'Polygon cutout', false, bounds));
  if (outer.length + holes.reduce((sum, ring) => sum + ring.length, 0) > 32768) throw new Error('A PCB polygon has too many vertices.');
  holes.forEach((hole, index) => {
    if (inRing(hole[0], outer) !== 1 || ringsIntersect(outer, hole)) throw new Error('A polygon cutout must lie strictly inside its boundary.');
    for (const other of holes.slice(0, index)) if (ringsIntersect(other, hole) || inRing(hole[0], other) >= 0 || inRing(other[0], hole) >= 0) throw new Error('Polygon cutouts must not overlap, touch or nest.');
  });
  return { outer, holes };
}

export function pointInPcbPolygon(point: Vec2, polygon: PcbPolygon): boolean {
  return inRing(point, polygon.outer) >= 0 && !polygon.holes.some((hole) => inRing(point, hole) > 0);
}

const distance = (point: Vec2, a: Vec2, b: Vec2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0;
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy);
};

/** Copper centerlines have a physical width; a line wholly inside a cutout stays disconnected. */
export function pcbPolygonTouchesStroke(polygon: PcbPolygon, points: Vec2[], width: number): boolean {
  if (points.some((point) => pointInPcbPolygon(point, polygon))) return true;
  const boundary = [polygon.outer, ...polygon.holes].flatMap(edges), radius = width / 2 + EPS;
  return points.some((b, i) => {
    const a = points[Math.max(0, i - 1)];
    return boundary.some(([c, d]) => intersects(a, b, c, d) || Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b)) <= radius);
  });
}

export function pcbPolygonsTouch(a: PcbPolygon, b: PcbPolygon): boolean {
  return a.outer.some((point) => pointInPcbPolygon(point, b)) || b.outer.some((point) => pointInPcbPolygon(point, a)) || [a.outer, ...a.holes].some((first) => [b.outer, ...b.holes].some((second) => ringsIntersect(first, second)));
}
