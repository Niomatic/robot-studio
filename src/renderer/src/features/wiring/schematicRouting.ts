import type { SymbolSide } from '@core/symbols';

export interface WirePoint { x: number; y: number }
export interface WireEnd extends WirePoint { side: SymbolSide }
export interface WireBox { x0: number; y0: number; x1: number; y1: number }
export type WireSegment = [WirePoint, WirePoint];
export interface WireGeometry { segments: WireSegment[]; junctions: WirePoint[] }

const EPS = 1e-6;
const same = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
const distance = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const between = (value: number, a: number, b: number) => value >= Math.min(a, b) - EPS && value <= Math.max(a, b) + EPS;
const contains = ([a, b]: WireSegment, p: WirePoint) => between(p.x, a.x, b.x) && between(p.y, a.y, b.y) && (Math.abs(a.x - b.x) < EPS ? Math.abs(p.x - a.x) < EPS : Math.abs(p.y - a.y) < EPS);
export const outward = (side: SymbolSide): WirePoint => ({ left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } })[side];

function enters([a, b]: WireSegment, box: WireBox): boolean {
  return Math.abs(a.x - b.x) < EPS
    ? between(a.x, box.x0, box.x1) && Math.min(Math.max(a.y, b.y), box.y1) - Math.max(Math.min(a.y, b.y), box.y0) > EPS
    : between(a.y, box.y0, box.y1) && Math.min(Math.max(a.x, b.x), box.x1) - Math.max(Math.min(a.x, b.x), box.x0) > EPS;
}

function segmentsOf(points: WirePoint[]): WireSegment[] {
  return points.slice(1).flatMap((point, i) => same(points[i], point) ? [] : [[points[i], point] as WireSegment]);
}

/** Crossings between different nets have no dot; touching an endpoint or sharing copper is avoided. */
function touchesForeign(segment: WireSegment, foreign: WireSegment[]): boolean {
  return foreign.some((other) => segment.some((point) => contains(other, point)) || other.some((point) => contains(segment, point)));
}

function routePair(a: WireEnd, b: WireEnd, obstacles: WireBox[], foreign: WireSegment[]): WireSegment[] | null {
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
  let best: { cost: number; segments: WireSegment[] } | null = null;
  for (const points of candidates) {
    const segments = segmentsOf(points);
    const cost = segments.reduce((sum, [from, to]) => sum + distance(from, to), 0) + segments.length * 8;
    if (best && cost >= best.cost) continue;
    if (segments.some((segment) => obstacles.some((box) => enters(segment, box)) || touchesForeign(segment, foreign))) continue;
    best = { cost, segments };
  }
  return best?.segments ?? null;
}

/** Merge common trunks before counting branch directions; duplicate strokes are not branches. */
export function wireGeometry(input: WireSegment[], ends: WireEnd[]): WireGeometry {
  const lines = new Map<string, { vertical: boolean; fixed: number; intervals: [number, number][] }>();
  for (const [a, b] of input) {
    if (same(a, b)) continue;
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
    for (const [a, b] of segments) if (contains([a, b], p)) {
      if (a.x < p.x - EPS || b.x < p.x - EPS) directions.add('left');
      if (a.x > p.x + EPS || b.x > p.x + EPS) directions.add('right');
      if (a.y < p.y - EPS || b.y < p.y - EPS) directions.add('top');
      if (a.y > p.y + EPS || b.y > p.y + EPS) directions.add('bottom');
    }
    for (const end of ends) if (same(end, p)) directions.add(({ left: 'right', right: 'left', top: 'bottom', bottom: 'top' })[end.side]);
    return directions.size >= 3;
  });
  return { segments, junctions };
}

/** A bounded local drawing heuristic; ambiguous or blocked routes fall back to named labels. */
export function routeConnections(ends: WireEnd[], bodies: WireBox[], otherPins: WirePoint[], foreign: WireSegment[]): WireGeometry | null {
  if (ends.length < 2) return null;
  const obstacles = [...bodies, ...otherPins.map((p) => ({ x0: p.x - 4, y0: p.y - 4, x1: p.x + 4, y1: p.y + 4 }))];
  const connected = [ends[0]];
  const remaining = ends.slice(1);
  const segments: WireSegment[] = [];
  while (remaining.length) {
    const choices = connected.flatMap((a) => remaining.map((b) => ({ a, b, distance: distance(a, b) }))).sort((a, b) => a.distance - b.distance);
    let next: { b: WireEnd; route: WireSegment[] } | undefined;
    for (const choice of choices) {
      const route = routePair(choice.a, choice.b, obstacles, foreign);
      if (route) { next = { b: choice.b, route }; break; }
    }
    if (!next?.route) return null;
    segments.push(...next.route);
    connected.push(next.b);
    remaining.splice(remaining.indexOf(next.b), 1);
  }
  return wireGeometry(segments, ends);
}
