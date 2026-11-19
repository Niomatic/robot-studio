import { pinKey, type End, type SheetLink, type SheetNet, type Sym } from '../schematicDrawing';
import type { WirePoint, WireSegment } from '../schematicRouting';
import type { Box } from './types';

/** The bodies a symbol draws: its box, or each sub-component's of a part drawn in several (brief 179). */
export function bodies(sym: Sym): Box[] {
  const at = (body: Box, dx = 0, dy = 0): Box => ({ x0: sym.x + dx + body.x0, y0: sym.y + dy + body.y0, x1: sym.x + dx + body.x1, y1: sym.y + dy + body.y1 });
  return sym.layout.units?.length ? sym.layout.units.map((unit) => at(unit.layout.body, unit.dx, unit.dy)) : [at(sym.layout.body)];
}

/** Everything a symbol takes on the sheet: its body, its pin stubs and its writing. */
export const extent = (sym: Sym): Box => ({ x0: sym.x + sym.layout.bounds.x0, y0: sym.y + sym.layout.bounds.y0, x1: sym.x + sym.layout.bounds.x1, y1: sym.y + sym.layout.bounds.y1 });

export const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** How far apart two boxes are, along the axis that separates them; 0 when they overlap. */
export const gap = (a: Box, b: Box): number => Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));

export const middle = (box: Box): [number, number] => [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];

export const segmentLength = ([a, b]: WireSegment): number => Math.hypot(b.x - a.x, b.y - a.y);

/** A run as its straight pieces. */
export const pieces = (link: SheetLink): WireSegment[] => link.points.slice(1).map((point, i): WireSegment => [link.points[i], point]);

export const runLength = (link: SheetLink): number => pieces(link).reduce((sum, piece) => sum + segmentLength(piece), 0);

/** Whether a straight piece of wire passes through the inside of a box — running along its edge, or ending on it, is not. */
export function crossesInside([a, b]: WireSegment, box: Box, inset = 1): boolean {
  const x0 = box.x0 + inset, x1 = box.x1 - inset, y0 = box.y0 + inset, y1 = box.y1 - inset;
  if (x0 >= x1 || y0 >= y1) return false;
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5));
  for (let i = 0; i <= steps; i++) {
    const p: WirePoint = { x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps };
    if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) return true;
  }
  return false;
}

/**
 * The box a net's label takes at a pin, as the window draws it (NetLines): a lead out from the pin — longer with a supply's
 * glyph — then the name, 8 units a character, written away from the symbol (to the right for a pin on the top or bottom).
 */
export function labelBox(net: SheetNet, end: End): Box {
  const glyph = !!net.powerKind && net.powerGlyphs.includes(pinKey(end.ref));
  const lead = glyph ? 24 : 12, out = end.side === 'left' ? [-1, 0] : end.side === 'right' ? [1, 0] : end.side === 'top' ? [0, -1] : [0, 1];
  const at = { x: end.x + out[0] * lead, y: end.y + out[1] * lead }, left = end.side === 'left';
  const x = at.x + (left ? -12 : 12), width = net.labelText.length * 8;
  return {
    x0: Math.min(end.x, at.x - 8, left ? x - width : x), x1: Math.max(end.x, at.x + 8, left ? x : x + width),
    y0: Math.min(end.y, at.y) - 9, y1: Math.max(end.y, at.y) + 11,
  };
}
