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

/** A net's runs as the project stores them, with one run replaced by `points`. */
export function wiresOf(links: SheetLink[], replaced?: { index: number; points: WirePoint[] }): SchematicWire[] {
  return links.map((link, i) => {
    const points = i === replaced?.index ? replaced.points : link.points;
    return { from: link.from.ref, to: link.to.ref, via: points.slice(1, -1).map((p): [number, number] => [p.x, p.y]) };
  });
}
