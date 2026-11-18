import type { SymbolSide } from './symbols';

export interface WirePoint { x: number; y: number }
export interface WireEnd extends WirePoint { side: SymbolSide }
export interface WireBox { x0: number; y0: number; x1: number; y1: number }
export type WireSegment = [WirePoint, WirePoint];
export interface WireGeometry { segments: WireSegment[]; junctions: WirePoint[] }
/** One run of a net from a pin to a pin, as its points (the pins first and last). */
export interface WireLink<E extends WireEnd = WireEnd> { a: E; b: E; points: WirePoint[] }
export interface RoutedConnections<E extends WireEnd = WireEnd> extends WireGeometry { links: WireLink<E>[] }

const EPS = 1e-6;
const same = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
const distance = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const between = (value: number, a: number, b: number) => value >= Math.min(a, b) - EPS && value <= Math.max(a, b) + EPS;
/** Whether p lies on the segment: on its line (orthogonal or 45°, brief 166 S3b) and between its ends. */
const contains = ([a, b]: WireSegment, p: WirePoint) => between(p.x, a.x, b.x) && between(p.y, a.y, b.y) && Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) < EPS * Math.max(1, Math.abs(b.x - a.x) + Math.abs(b.y - a.y));
/** A segment that is neither horizontal nor vertical: a 45° run drawn by hand. */
export const diagonal = ([a, b]: WireSegment) => Math.abs(a.x - b.x) >= EPS && Math.abs(a.y - b.y) >= EPS;
export const outward = (side: SymbolSide): WirePoint => ({ left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } })[side];

function enters([a, b]: WireSegment, box: WireBox): boolean {
  return Math.abs(a.x - b.x) < EPS
    ? between(a.x, box.x0, box.x1) && Math.min(Math.max(a.y, b.y), box.y1) - Math.max(Math.min(a.y, b.y), box.y0) > EPS
    : between(a.y, box.y0, box.y1) && Math.min(Math.max(a.x, b.x), box.x1) - Math.max(Math.min(a.x, b.x), box.x0) > EPS;
}

export function segmentsOf(points: WirePoint[]): WireSegment[] {
  return points.slice(1).flatMap((point, i) => same(points[i], point) ? [] : [[points[i], point] as WireSegment]);
}

const inLine = (a: WirePoint, b: WirePoint, c: WirePoint) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) < EPS;

/** No repeated points, no point in the middle of a straight run (a run that doubles back on itself folds away). */
export function simplifyPath(points: WirePoint[]): WirePoint[] {
  const out: WirePoint[] = [];
  for (const p of points) {
    out.push(p);
    for (;;) {
      const n = out.length;
      if (n >= 2 && same(out[n - 2], out[n - 1])) out.splice(n - 1, 1);
      else if (n >= 3 && inLine(out[n - 3], out[n - 2], out[n - 1])) out.splice(n - 2, 1);
      else break;
    }
  }
  return out;
}

/** Crossings between different nets have no dot; touching an endpoint or sharing copper is avoided. */
function touchesForeign(segment: WireSegment, foreign: WireSegment[]): boolean {
  return foreign.some((other) => segment.some((point) => contains(other, point)) || other.some((point) => contains(segment, point)));
}

function routePair(a: WireEnd, b: WireEnd, obstacles: WireBox[], foreign: WireSegment[]): { segments: WireSegment[]; points: WirePoint[] } | null {
  const tip = (end: WireEnd): WirePoint | null => {
    const d = outward(end.side);
    for (let length = 16; length <= 160; length += 12) {
      const point = { x: end.x + d.x * length, y: end.y + d.y * length };
      if (obstacles.some((box) => enters([end, point], box))) return null;
      if (!foreign.some((segment) => contains(segment, point))) return point;
    }
    return null;
  };
  const [ao, bo] = [tip(a), tip(b)];
  if (!ao || !bo) return null;
  const xs = new Set([ao.x, bo.x, (ao.x + bo.x) / 2]);
  const ys = new Set([ao.y, bo.y, (ao.y + bo.y) / 2]);
  for (const box of obstacles) { xs.add(box.x0 - 12); xs.add(box.x1 + 12); ys.add(box.y0 - 12); ys.add(box.y1 + 12); }
  for (const segment of foreign) for (const p of segment) { xs.add(p.x - 12); xs.add(p.x + 12); ys.add(p.y - 12); ys.add(p.y + 12); }
  const lanes = (values: Set<number>, from: number, to: number) => {
    const list = [...values];
    const score = (value: number) => Math.min(Math.abs(value - from), Math.abs(value - to), Math.abs(value - (from + to) / 2));
    return [...new Set([...list.sort((a, b) => score(a) - score(b)).slice(0, 32), Math.min(...list), Math.max(...list)])];
  };
  const candidates = [
    [a, ao, { x: bo.x, y: ao.y }, bo, b], [a, ao, { x: ao.x, y: bo.y }, bo, b],
    ...lanes(xs, ao.x, bo.x).map((x) => [a, ao, { x, y: ao.y }, { x, y: bo.y }, bo, b]),
    ...lanes(ys, ao.y, bo.y).map((y) => [a, ao, { x: ao.x, y }, { x: bo.x, y }, bo, b]),
  ];
  let best: { cost: number; segments: WireSegment[]; points: WirePoint[] } | null = null;
  for (const points of candidates) {
    const segments = segmentsOf(points);
    const cost = segments.reduce((sum, [from, to]) => sum + distance(from, to), 0) + segments.length * 8;
    if (best && cost >= best.cost) continue;
    if (segments.some((segment) => obstacles.some((box) => enters(segment, box)) || touchesForeign(segment, foreign))) continue;
    best = { cost, segments, points };
  }
  // The segments of the run as it is drawn: a run that went past its turn and came back leaves no stub (brief 166, S3c).
  if (!best) return null;
  const points = simplifyPath(best.points);
  return { segments: segmentsOf(points), points };
}

/** Merge common trunks before counting branch directions; duplicate strokes are not branches. */
export function wireGeometry(input: WireSegment[], ends: WireEnd[]): WireGeometry {
  const lines = new Map<string, { vertical: boolean; fixed: number; intervals: [number, number][] }>();
  // A 45° run is kept as it is: only straight runs share trunks.
  const slanted: WireSegment[] = [];
  for (const [a, b] of input) {
    if (same(a, b)) continue;
    if (diagonal([a, b])) { slanted.push([a, b]); continue; }
    const vertical = Math.abs(a.x - b.x) < EPS;
    const fixed = vertical ? a.x : a.y;
    const key = `${vertical}:${fixed}`;
    const line = lines.get(key) ?? { vertical, fixed, intervals: [] };
    const values = vertical ? [a.y, b.y] : [a.x, b.x];
    line.intervals.push([Math.min(...values), Math.max(...values)]);
    lines.set(key, line);
  }
  const segments: WireSegment[] = [];
  for (const { vertical, fixed, intervals } of lines.values()) {
    const merged: [number, number][] = [];
    for (const interval of intervals.sort((a, b) => a[0] - b[0])) {
      const last = merged[merged.length - 1];
      if (last && interval[0] <= last[1] + EPS) last[1] = Math.max(last[1], interval[1]);
      else merged.push([...interval]);
    }
    for (const [a, b] of merged) segments.push(vertical ? [{ x: fixed, y: a }, { x: fixed, y: b }] : [{ x: a, y: fixed }, { x: b, y: fixed }]);
  }
  segments.push(...slanted);
  const points = new Map<string, WirePoint>();
  const add = (p: WirePoint) => points.set(`${p.x}:${p.y}`, p);
  segments.forEach((segment) => segment.forEach(add));
  ends.forEach(add);
  for (const [a, b] of segments) for (const [c, d] of segments) {
    if (a.x !== b.x || c.y !== d.y) continue;
    const p = { x: a.x, y: c.y };
    if (contains([a, b], p) && contains([c, d], p)) add(p);
  }
  const junctions = [...points.values()].filter((p) => {
    const directions = new Set<string>();
    // Each way a wire leaves p, in eight directions: a 45° run is a way of its own.
    const way = (q: WirePoint) => `${Math.sign(Math.round(q.x - p.x))}:${Math.sign(Math.round(q.y - p.y))}`;
    for (const [a, b] of segments) if (contains([a, b], p)) for (const q of [a, b]) if (!same(q, p)) directions.add(way(q));
    for (const end of ends) if (same(end, p)) directions.add(({ left: '1:0', right: '-1:0', top: '0:1', bottom: '0:-1' })[end.side]);
    return directions.size >= 3;
  });
  return { segments, junctions };
}

/**
 * A bounded local drawing heuristic; ambiguous or blocked routes fall back to named labels.
 * `drawn` are runs already drawn by hand (their ends among `ends`): the pins they join start out
 * joined, and only what they leave apart is routed — one run per piece, never a second loop.
 */
export function routeConnections<E extends WireEnd>(ends: E[], bodies: WireBox[], otherPins: WirePoint[], foreign: WireSegment[], drawn: WireLink<E>[] = []): RoutedConnections<E> | null {
  if (ends.length < 2) return null;
  const obstacles = [...bodies, ...otherPins.map((p) => ({ x0: p.x - 4, y0: p.y - 4, x1: p.x + 4, y1: p.y + 4 }))];
  // The pieces the drawn runs make, largest first: that one is where routing starts.
  const piece = new Map<E, E[]>(ends.map((end) => [end, [end]]));
  for (const { a, b } of drawn) {
    const [pa, pb] = [piece.get(a), piece.get(b)];
    if (!pa || !pb || pa === pb) continue;
    pa.push(...pb);
    for (const end of pb) piece.set(end, pa);
  }
  const pieces = [...new Set(piece.values())].sort((x, y) => y.length - x.length);
  const connected = [...pieces[0]];
  const remaining = pieces.slice(1);
  const segments: WireSegment[] = drawn.flatMap((link) => segmentsOf(link.points));
  const links: WireLink<E>[] = [...drawn];
  while (remaining.length) {
    const choices = connected.flatMap((a) => remaining.flatMap((group) => group.map((b) => ({ a, b, group, distance: distance(a, b) })))).sort((a, b) => a.distance - b.distance);
    let next: { a: E; b: E; group: E[]; route: { segments: WireSegment[]; points: WirePoint[] } } | undefined;
    for (const choice of choices) {
      const route = routePair(choice.a, choice.b, obstacles, foreign);
      if (route) { next = { ...choice, route }; break; }
    }
    if (!next) return null;
    segments.push(...next.route.segments);
    links.push({ a: next.a, b: next.b, points: next.route.points });
    connected.push(...next.group);
    remaining.splice(remaining.indexOf(next.group), 1);
  }
  return { ...wireGeometry(segments, ends), links };
}
