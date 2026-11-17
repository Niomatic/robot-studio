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

/** Whether a ring crosses or touches itself (b omitted) or another ring; big rings ask the grid of edges instead of sweeping. */
function ringsIntersect(a: Vec2[], b = a): boolean {
  const self = a === b;
  if (a.length + (self ? 0 : b.length) > 96) return indexedRingsIntersect(a, b);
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

function indexedRingsIntersect(a: Vec2[], b: Vec2[]): boolean {
  const self = a === b, [large, small] = self || a.length >= b.length ? [a, b] : [b, a], n = large.length;
  // One grid per ring: a boundary is asked about each of its cutouts in turn.
  let index = ringIndexes.get(large);
  if (!index) { index = polygonIndex({ outer: large, holes: [] }); ringIndexes.set(large, index); }
  return small.some((c, i) => {
    const d = small[(i + 1) % small.length];
    const box: [number, number, number, number] = [Math.min(c[0], d[0]) - PAD, Math.min(c[1], d[1]) - PAD, Math.max(c[0], d[0]) + PAD, Math.max(c[1], d[1]) + PAD];
    // Within one ring each pair is asked once, and an edge never about the edges it shares a corner with.
    return visitEdges(index, box, (e) => (!self || e > i && e - i !== 1 && e - i !== n - 1) && intersects(c, d, [index.ax[e], index.ay[e]], [index.bx[e], index.by[e]]));
  });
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

/**
 * A filled pour has thousands of vertices, and connectivity asks it hundreds of questions: every edge is put once into a
 * grid of cells (what lies near a stroke) and into horizontal bands (what a ray from a point crosses). Kept per polygon
 * object, so a board that does not change its fill builds it once. The answers are those of the plain loops over all edges.
 */
interface PolygonIndex {
  box: [number, number, number, number]; rings: number;
  ax: Float64Array; ay: Float64Array; bx: Float64Array; by: Float64Array; ring: Int32Array;
  x0: number; y0: number; cw: number; ch: number; cols: number; rows: number; bh: number; bandRows: number;
  cells: Int32Array; cellEdges: Int32Array; bands: Int32Array; bandEdges: Int32Array;
  stamp: Int32Array; mark: number; on: Uint8Array; odd: Uint8Array;
}
const PAD = 1e-6;
const indexes = new WeakMap<PcbPolygon, PolygonIndex>(), ringIndexes = new WeakMap<Vec2[], PolygonIndex>();

function polygonIndex(polygon: PcbPolygon): PolygonIndex {
  const known = indexes.get(polygon);
  if (known) return known;
  const rings = [polygon.outer, ...polygon.holes], n = rings.reduce((sum, ring) => sum + ring.length, 0);
  const ax = new Float64Array(n), ay = new Float64Array(n), bx = new Float64Array(n), by = new Float64Array(n), ring = new Int32Array(n);
  let e = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  rings.forEach((points, r) => points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    ax[e] = a[0]; ay[e] = a[1]; bx[e] = b[0]; by[e] = b[1]; ring[e++] = r;
    x0 = Math.min(x0, a[0]); y0 = Math.min(y0, a[1]); x1 = Math.max(x1, a[0]); y1 = Math.max(y1, a[1]);
  }));
  // A boundary is a curve, not an area: cells about as large as a few of its edges, at most four cells an edge.
  const width = Math.max(x1 - x0, PAD), height = Math.max(y1 - y0, PAD), cell = Math.max(Math.sqrt(width * height / (4 * n)), PAD);
  const cols = Math.max(1, Math.min(1024, Math.ceil(width / cell))), rows = Math.max(1, Math.min(1024, Math.ceil(height / cell))), bandRows = Math.max(1, Math.min(2048, Math.ceil(n / 4)));
  const cw = Math.max(width / cols, PAD), ch = Math.max(height / rows, PAD), bh = Math.max(height / bandRows, PAD);
  const col = (x: number) => Math.max(0, Math.min(cols - 1, Math.floor((x - x0) / cw))), row = (y: number) => Math.max(0, Math.min(rows - 1, Math.floor((y - y0) / ch)));
  const band = (y: number) => Math.max(0, Math.min(bandRows - 1, Math.floor((y - y0) / bh)));
  const span = (i: number) => [col(Math.min(ax[i], bx[i]) - PAD), col(Math.max(ax[i], bx[i]) + PAD), row(Math.min(ay[i], by[i]) - PAD), row(Math.max(ay[i], by[i]) + PAD), band(Math.min(ay[i], by[i]) - PAD), band(Math.max(ay[i], by[i]) + PAD)];
  // Two passes each, counting then filling, so the lists are flat arrays.
  const cells = new Int32Array(cols * rows + 1), bands = new Int32Array(bandRows + 1);
  for (let i = 0; i < n; i++) { const [c0, c1, r0, r1, b0, b1] = span(i); for (let b = b0; b <= b1; b++) bands[b + 1]++; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r * cols + c + 1]++; }
  for (let i = 0; i < cols * rows; i++) cells[i + 1] += cells[i];
  for (let i = 0; i < bandRows; i++) bands[i + 1] += bands[i];
  const cellEdges = new Int32Array(cells[cols * rows]), bandEdges = new Int32Array(bands[bandRows]), cellAt = cells.slice(0, -1), bandAt = bands.slice(0, -1);
  for (let i = 0; i < n; i++) { const [c0, c1, r0, r1, b0, b1] = span(i); for (let b = b0; b <= b1; b++) bandEdges[bandAt[b]++] = i; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cellEdges[cellAt[r * cols + c]++] = i; }
  const index: PolygonIndex = { box: [x0 - PAD, y0 - PAD, x1 + PAD, y1 + PAD], rings: rings.length, ax, ay, bx, by, ring, x0, y0, cw, ch, cols, rows, bh, bandRows, cells, cellEdges, bands, bandEdges, stamp: new Int32Array(n), mark: 0, on: new Uint8Array(rings.length), odd: new Uint8Array(rings.length) };
  indexes.set(polygon, index);
  return index;
}

function pointInIndex(index: PolygonIndex, point: Vec2): boolean {
  const [x0, y0, x1, y1] = index.box;
  if (point[0] < x0 || point[0] > x1 || point[1] < y0 || point[1] > y1) return false;
  const r = Math.max(0, Math.min(index.bandRows - 1, Math.floor((point[1] - index.y0) / index.bh)));
  // inRing for every ring at once: on its boundary, or the parity of what a ray to the right crosses.
  const { on, odd } = index;
  on.fill(0); odd.fill(0);
  for (let k = index.bands[r]; k < index.bands[r + 1]; k++) {
    const e = index.bandEdges[k], ya = index.ay[e], yb = index.by[e];
    // An edge that does not reach the point's height, or lies wholly left of it, can neither hold it nor be crossed.
    if (point[1] < Math.min(ya, yb) - EPS || point[1] > Math.max(ya, yb) + EPS || point[0] > Math.max(index.ax[e], index.bx[e]) + EPS) continue;
    const a: Vec2 = [index.ax[e], ya], b: Vec2 = [index.bx[e], yb];
    if (onSegment(point, a, b)) on[index.ring[e]] = 1;
    else if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) odd[index.ring[e]] ^= 1;
  }
  const inside = (ring: number) => on[ring] ? 0 : odd[ring] ? 1 : -1;
  if (inside(0) < 0) return false;
  for (let ring = 1; ring < index.rings; ring++) if (inside(ring) > 0) return false;
  return true;
}

/** Visits the boundary edges of a polygon that may lie in a box; stops at the first visit that answers true. */
export function pcbPolygonEdgesNear(polygon: PcbPolygon, box: [number, number, number, number], visit: (a: Vec2, b: Vec2) => boolean): boolean {
  const index = polygonIndex(polygon);
  return visitEdges(index, box, (e) => visit([index.ax[e], index.ay[e]], [index.bx[e], index.by[e]]));
}

function visitEdges(index: PolygonIndex, box: [number, number, number, number], visit: (edge: number) => boolean): boolean {
  const [x0, y0, x1, y1] = index.box;
  if (box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1) return false;
  const col = (x: number) => Math.max(0, Math.min(index.cols - 1, Math.floor((x - index.x0) / index.cw))), row = (y: number) => Math.max(0, Math.min(index.rows - 1, Math.floor((y - index.y0) / index.ch)));
  const mark = ++index.mark;
  for (let r = row(box[1]); r <= row(box[3]); r++) for (let c = col(box[0]); c <= col(box[2]); c++) {
    const cell = r * index.cols + c;
    for (let k = index.cells[cell]; k < index.cells[cell + 1]; k++) {
      const e = index.cellEdges[k];
      if (index.stamp[e] === mark) continue;
      index.stamp[e] = mark;
      if (visit(e)) return true;
    }
  }
  return false;
}

export function pointInPcbPolygon(point: Vec2, polygon: PcbPolygon): boolean {
  return pointInIndex(polygonIndex(polygon), point);
}

const distance = (point: Vec2, a: Vec2, b: Vec2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0;
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy);
};

/** Copper centerlines have a physical width; a line wholly inside a cutout stays disconnected. */
export function pcbPolygonTouchesStroke(polygon: PcbPolygon, points: Vec2[], width: number): boolean {
  const index = polygonIndex(polygon);
  if (points.some((point) => pointInIndex(index, point))) return true;
  const radius = width / 2 + EPS, reach = radius + PAD;
  return points.some((b, i) => {
    const a = points[Math.max(0, i - 1)];
    const box: [number, number, number, number] = [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach, Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach];
    return pcbPolygonEdgesNear(polygon, box, (c, d) => intersects(a, b, c, d) || Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b)) <= radius);
  });
}

const touching = new WeakMap<PcbPolygon, WeakMap<PcbPolygon, boolean>>();

/** Kept per pair: the islands of a fill are asked about each other again for every change of the copper around them. */
export function pcbPolygonsTouch(a: PcbPolygon, b: PcbPolygon): boolean {
  const known = touching.get(a)?.get(b);
  if (known !== undefined) return known;
  const answer = polygonsTouch(a, b);
  if (!touching.has(a)) touching.set(a, new WeakMap());
  touching.get(a)!.set(b, answer);
  return answer;
}

function polygonsTouch(a: PcbPolygon, b: PcbPolygon): boolean {
  const [ax0, ay0, ax1, ay1] = polygonIndex(a).box, [bx0, by0, bx1, by1] = polygonIndex(b).box;
  if (ax1 < bx0 || bx1 < ax0 || ay1 < by0 || by1 < ay0) return false;
  if (a.outer.some((point) => pointInPcbPolygon(point, b)) || b.outer.some((point) => pointInPcbPolygon(point, a))) return true;
  // Any edge of one crossing or touching any edge of the other: the smaller one's edges against the larger one's grid.
  const [small, large] = polygonIndex(a).ax.length <= polygonIndex(b).ax.length ? [a, b] : [b, a];
  return [small.outer, ...small.holes].some((ring) => ring.some((c, i) => {
    const d = ring[(i + 1) % ring.length];
    return pcbPolygonEdgesNear(large, [Math.min(c[0], d[0]) - PAD, Math.min(c[1], d[1]) - PAD, Math.max(c[0], d[0]) + PAD, Math.max(c[1], d[1]) + PAD], (e, f) => intersects(c, d, e, f));
  }));
}
