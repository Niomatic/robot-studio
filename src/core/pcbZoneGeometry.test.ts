import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { normalizePcbPolygon, pcbPolygonEdgesNear, pcbPolygonTouchesStroke, pcbPolygonsTouch, pointInPcbPolygon, type PcbPolygon } from './pcbZoneGeometry';
import type { Vec2 } from './types';

// The plain loops over every edge that the indexed queries replaced: they define the right answer.
const EPS = 1e-9;
const cross = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const orientation = (a: Vec2, b: Vec2, c: Vec2) => { const value = cross(a, b, c), tolerance = EPS * Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1])); return Math.abs(value) <= tolerance ? 0 : Math.sign(value); };
const onSegment = (p: Vec2, a: Vec2, b: Vec2) => orientation(a, b, p) === 0 && p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;
const intersects = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => { const abC = orientation(a, b, c), abD = orientation(a, b, d), cdA = orientation(c, d, a), cdB = orientation(c, d, b); return abC * abD < 0 && cdA * cdB < 0 || !abC && onSegment(c, a, b) || !abD && onSegment(d, a, b) || !cdA && onSegment(a, c, d) || !cdB && onSegment(b, c, d); };
const edges = (ring: Vec2[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as [Vec2, Vec2]);
function inRing(point: Vec2, ring: Vec2[]): number {
  let inside = false;
  for (const [a, b] of edges(ring)) {
    if (onSegment(point, a, b)) return 0;
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? 1 : -1;
}
const pointIn = (point: Vec2, polygon: PcbPolygon) => inRing(point, polygon.outer) >= 0 && !polygon.holes.some((hole) => inRing(point, hole) > 0);
const distance = (point: Vec2, a: Vec2, b: Vec2) => { const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy, t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0; return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy); };
function touchesStroke(polygon: PcbPolygon, points: Vec2[], width: number): boolean {
  if (points.some((point) => pointIn(point, polygon))) return true;
  const boundary = [polygon.outer, ...polygon.holes].flatMap(edges), radius = width / 2 + EPS;
  return points.some((b, i) => { const a = points[Math.max(0, i - 1)]; return boundary.some(([c, d]) => intersects(a, b, c, d) || Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b)) <= radius); });
}
const ringsCross = (a: Vec2[], b: Vec2[]) => edges(a).some(([p, q]) => edges(b).some(([r, s]) => intersects(p, q, r, s)));
const polygonsTouch = (a: PcbPolygon, b: PcbPolygon) => a.outer.some((point) => pointIn(point, b)) || b.outer.some((point) => pointIn(point, a)) || [a.outer, ...a.holes].some((first) => [b.outer, ...b.holes].some((second) => ringsCross(first, second)));

const fill = JSON.parse(readFileSync(resolve('src/core/samples/hexapod/pcbZonesFill.json'), 'utf8')) as { zones: { layer: string; polygons: PcbPolygon[] }[] };
const polygons = fill.zones.flatMap((zone) => zone.polygons);
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it('answers what the plain loops answer on the real H1 fill: points, vertices, strokes near its edges and its islands', () => {
  for (const polygon of polygons) {
    const xs = polygon.outer.map((p) => p[0]), ys = polygon.outer.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...ys) - 2, Math.max(...ys) + 2];
    const somewhere = (): Vec2 => [x0 + random() * (x1 - x0), y0 + random() * (y1 - y0)];
    // Vertices and edge middles of every ring are the hard cases: on the boundary, exactly.
    const rings = [polygon.outer, ...polygon.holes];
    const boundary = rings.flatMap((ring) => ring.filter((_, i) => i % 7 === 0).flatMap((a, i) => { const b = ring[(i * 7 + 1) % ring.length]; return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Vec2]; }));
    for (const point of [...boundary.slice(0, 300), ...Array.from({ length: 300 }, somewhere)]) expect(pointInPcbPolygon(point, polygon), `${point}`).toBe(pointIn(point, polygon));
    for (let i = 0; i < 80; i++) {
      const start = i % 3 ? somewhere() : boundary[i % boundary.length], points: Vec2[] = [start, [start[0] + (random() - .5) * 3, start[1] + (random() - .5) * 3], [start[0] + (random() - .5) * 6, start[1] + (random() - .5) * 6]];
      const width = [0, .2, .5, 1.2][i % 4], stroke = points.slice(0, 1 + (i % 3));
      expect(pcbPolygonTouchesStroke(polygon, stroke, width), `${stroke} ${width}`).toBe(touchesStroke(polygon, stroke, width));
    }
  }
  // The plain pairwise loop is quadratic: islands of the big pour against the small ones only.
  const size = (polygon: PcbPolygon) => polygon.outer.length + polygon.holes.reduce((sum, ring) => sum + ring.length, 0);
  for (const a of polygons) for (const b of polygons) if (a !== b && size(a) * size(b) < 4e5) expect(pcbPolygonsTouch(a, b)).toBe(polygonsTouch(a, b));
}, 60_000);

it('finds every edge that may lie in a box, and only visits each once', () => {
  const polygon = polygons.reduce((big, next) => next.outer.length > big.outer.length ? next : big);
  const all = [polygon.outer, ...polygon.holes].flatMap(edges);
  for (let i = 0; i < 50; i++) {
    const [x, y] = polygon.outer[Math.floor(random() * polygon.outer.length)], size = random() * 4;
    const box: [number, number, number, number] = [x - size, y - size, x + size, y + size];
    const seen: string[] = [];
    pcbPolygonEdgesNear(polygon, box, (a, b) => { seen.push(`${a}|${b}`); return false; });
    expect(new Set(seen).size).toBe(seen.length);
    const inside = all.filter(([a, b]) => Math.max(a[0], b[0]) >= box[0] && Math.min(a[0], b[0]) <= box[2] && Math.max(a[1], b[1]) >= box[1] && Math.min(a[1], b[1]) <= box[3]);
    for (const [a, b] of inside) expect(seen).toContain(`${a}|${b}`);
  }
});

it('finds a ring that crosses or touches itself, and passes the real fill, as the sweep did', () => {
  // The H1 fill passes validation (each ring is simple), whichever way it is asked.
  for (const polygon of polygons) expect(() => normalizePcbPolygon(polygon)).not.toThrow();
  const big = polygons.reduce((a, b) => a.outer.length > b.outer.length ? a : b).outer;
  // A bow tie in a long ring: two far edges crossing.
  const crossed = big.map((p) => [p[0], p[1]] as Vec2);
  const [i, j] = [10, Math.floor(crossed.length / 2)];
  [crossed[i], crossed[j]] = [crossed[j], crossed[i]];
  expect(() => normalizePcbPolygon({ outer: crossed, holes: [] })).toThrow(/cross or touch itself|doubles back|repeated/);
  // A long ring that touches a cutout is refused as before.
  const square: Vec2[] = Array.from({ length: 200 }, (_, k) => k < 50 ? [k, 0] : k < 100 ? [50, k - 50] : k < 150 ? [150 - k, 50] : [0, 200 - k]);
  expect(() => normalizePcbPolygon({ outer: square, holes: [[[10, 10], [20, 10], [20, 20], [10, 20]]] })).not.toThrow();
  expect(() => normalizePcbPolygon({ outer: square, holes: [[[0, 10], [20, 10], [20, 20], [10, 20]]] })).toThrow(/strictly inside/);
});
