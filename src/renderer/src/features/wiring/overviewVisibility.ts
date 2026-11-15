import { outward, wireGeometry, type WireBox, type WireEnd, type WirePoint, type WireSegment } from '@core/schematicRouting';
import { overviewSegmentBlocked as blocked } from './overviewGeometry';
const distance = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export interface OverviewVisibilityFailure { reason: 'escape' | 'grid-budget' | 'search-budget' | 'disconnected'; a: WireEnd; b: WireEnd; visits?: number; grid?: number }

/** Bounded visibility fallback for the diagram's local router; this is never an electrical autorouter. */
function visiblePair(a: WireEnd, b: WireEnd, boxes: WireBox[], report?: (failure: OverviewVisibilityFailure) => void): WireSegment[] | null {
  const escape = (end: WireEnd) => { const d = outward(end.side); return { x: end.x + d.x * 16, y: end.y + d.y * 16 }; };
  const start = escape(a), end = escape(b);
  if (blocked([a, start], boxes) || blocked([b, end], boxes)) { report?.({ reason: 'escape', a, b }); return null; }
  const xs = [...new Set([start.x, end.x, ...boxes.flatMap((box) => [box.x0 - 2, box.x1 + 2])])].sort((a, b) => a - b);
  const ys = [...new Set([start.y, end.y, ...boxes.flatMap((box) => [box.y0 - 2, box.y1 + 2])])].sort((a, b) => a - b);
  if (boxes.length > 128 || xs.length * ys.length > 40000) { report?.({ reason: 'grid-budget', a, b, grid: xs.length * ys.length }); return null; }
  const width = xs.length, index = (point: WirePoint) => ys.indexOf(point.y) * width + xs.indexOf(point.x);
  const source = index(start), target = index(end), point = (id: number) => ({ x: xs[id % width], y: ys[Math.floor(id / width)] });
  const costs = new Map<number, number>([[source, 0]]), previous = new Map<number, number>();
  const heap: { id: number; score: number; cost: number }[] = [];
  const push = (item: typeof heap[number]) => {
    let at = heap.length; heap.push(item);
    while (at > 0) { const parent = (at - 1) >> 1; if (heap[parent].score <= item.score) break; heap[at] = heap[parent]; at = parent; }
    heap[at] = item;
  };
  const pop = () => {
    const first = heap[0], last = heap.pop()!;
    if (heap.length) {
      let at = 0;
      while (at * 2 + 1 < heap.length) {
        let child = at * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++;
        if (heap[child].score >= last.score) break;
        heap[at] = heap[child]; at = child;
      }
      heap[at] = last;
    }
    return first;
  };
  push({ id: source, score: distance(start, end), cost: 0 });
  let visited = 0;
  for (; heap.length && visited < 12000; visited++) {
    const current = pop();
    if (current.cost !== costs.get(current.id)) continue;
    if (current.id === target) {
      const points = [end]; let id = target;
      while (id !== source) { id = previous.get(id)!; points.push(point(id)); }
      const ordered = [a, ...points.reverse(), b];
      return ordered.slice(1).map((p, i) => [ordered[i], p] as WireSegment).filter(([a, b]) => distance(a, b) > 0);
    }
    const x = current.id % width, y = Math.floor(current.id / width), from = point(current.id), parent = previous.has(current.id) ? point(previous.get(current.id)!) : null;
    for (const next of [x ? current.id - 1 : -1, x + 1 < width ? current.id + 1 : -1, y ? current.id - width : -1, y + 1 < ys.length ? current.id + width : -1]) {
      if (next < 0) continue;
      const to = point(next), turn = parent && (parent.x === from.x) !== (from.x === to.x) ? 8 : 0;
      const cost = current.cost + distance(from, to) + turn;
      if (cost >= (costs.get(next) ?? Infinity) || blocked([from, to], boxes)) continue;
      costs.set(next, cost); previous.set(next, current.id);
      push({ id: next, cost, score: cost + distance(to, end) });
    }
  }
  report?.({ reason: heap.length ? 'search-budget' : 'disconnected', a, b, visits: visited, grid: xs.length * ys.length });
  return null;
}

export function overviewVisibility(ends: WireEnd[], boxes: WireBox[], report?: (failure: OverviewVisibilityFailure) => void) {
  const connected = [ends[0]], remaining = ends.slice(1), segments: WireSegment[] = [];
  while (remaining.length) {
    const pairs = connected.flatMap((a) => remaining.map((b) => ({ a, b, cost: distance(a, b) }))).sort((a, b) => a.cost - b.cost);
    const next = pairs[0], route = visiblePair(next.a, next.b, boxes, report);
    if (!route) return null;
    segments.push(...route); connected.push(next.b); remaining.splice(remaining.indexOf(next.b), 1);
  }
  return wireGeometry(segments, ends);
}
