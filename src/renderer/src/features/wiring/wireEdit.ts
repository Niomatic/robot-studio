import { SCH } from '@core/schematic';
import type { SheetLink } from '@core/schematicDrawing';
import { simplifyPath, type WirePoint } from '@core/schematicRouting';
import type { SchematicWire } from '@core/schematicWires';

/** Dragging one segment of a drawn run across itself (brief 114): pure, so the sheet and its tests share it. */

export const snapToGrid = (value: number): number => Math.round(value / SCH.grid) * SCH.grid;

/** A segment runs left–right (it moves up or down) or up–down (it moves sideways). */
export const isHorizontal = (a: WirePoint, b: WirePoint): boolean => a.y === b.y;

/**
 * The run `points` (a pin first and last) with segment `index` moved across itself to `to`. The
 * segments either side stretch; a segment that starts or ends on a pin keeps a short stub on that
 * pin and turns, so the run stays attached and orthogonal.
 */
export function moveSegment(points: WirePoint[], index: number, to: number): WirePoint[] {
  const [a, b] = [points[index], points[index + 1]];
  const along: 'x' | 'y' = isHorizontal(a, b) ? 'x' : 'y';
  const across: 'x' | 'y' = along === 'x' ? 'y' : 'x';
  const at = (p: WirePoint, value: number): WirePoint => (across === 'x' ? { x: value, y: p.y } : { x: p.x, y: value });
  const first = index === 0, last = index + 1 === points.length - 1;
  const dir = Math.sign(b[along] - a[along]);
  const stub = Math.min(SCH.grid, Math.abs(b[along] - a[along]) / (first && last ? 3 : 2));
  const offset = (p: WirePoint, d: number): WirePoint => (along === 'x' ? { x: p.x + d, y: p.y } : { x: p.x, y: p.y + d });
  const start = first ? [a, offset(a, dir * stub), at(offset(a, dir * stub), to)] : [at(a, to)];
  const end = last ? [at(offset(b, -dir * stub), to), offset(b, -dir * stub), b] : [at(b, to)];
  return simplifyPath([...points.slice(0, index), ...start, ...end, ...points.slice(index + 2)]);
}

/**
 * The run `points` with its bend `index` (not a pin) moved to `to` (brief 166, S2): the bends either side follow along the
 * segment they share with it, so the run stays orthogonal; next to a pin the sheet turns a corner at the pin.
 */
export function moveBend(points: WirePoint[], index: number, to: WirePoint): WirePoint[] {
  if (index <= 0 || index >= points.length - 1) return points;
  const old = points[index], out = points.map((p) => ({ ...p }));
  out[index] = { x: to.x, y: to.y };
  for (const n of [index - 1, index + 1]) {
    if (n <= 0 || n >= points.length - 1) continue;
    if (points[n].y === old.y) out[n] = { ...out[n], y: to.y };
    else if (points[n].x === old.x) out[n] = { ...out[n], x: to.x };
  }
  return out;
}

/** The run with a bend put into segment `index` at `at` (onto the segment, on the grid): what breaking a wire there starts from. */
export function breakSegment(points: WirePoint[], index: number, at: WirePoint): { points: WirePoint[]; bend: number } {
  const [a, b] = [points[index], points[index + 1]];
  const clamp = (v: number, p: number, q: number) => Math.min(Math.max(snapToGrid(v), Math.min(p, q)), Math.max(p, q));
  const point = isHorizontal(a, b) ? { x: clamp(at.x, a.x, b.x), y: a.y } : { x: a.x, y: clamp(at.y, a.y, b.y) };
  return { points: [...points.slice(0, index + 1), point, ...points.slice(index + 1)], bend: index + 1 };
}

/** A net's runs as the project stores them, with one run replaced by `points`. */
export function wiresOf(links: SheetLink[], replaced?: { index: number; points: WirePoint[] }): SchematicWire[] {
  return links.map((link, i) => {
    const points = i === replaced?.index ? replaced.points : link.points;
    return { from: link.from.ref, to: link.to.ref, via: points.slice(1, -1).map((p): [number, number] => [p.x, p.y]), ...(link.diagonal ? { diagonal: true as const } : {}) };
  });
}
