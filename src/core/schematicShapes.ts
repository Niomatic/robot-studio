import type { Vec2 } from './types';

/**
 * Lines, arrows and rectangles on a schematic page (brief 166, S2): what a person draws round a block of the circuit, or to
 * point at something a note explains. Drawing only: a shape connects nothing. Two points each, in sheet units — a line's or
 * an arrow's ends (the arrow's head at `to`), a rectangle's corners.
 */
export const SHAPE_KINDS = ['line', 'arrow', 'rect'] as const;
export type ShapeKind = typeof SHAPE_KINDS[number];
export interface SheetShape { id: string; kind: ShapeKind; from: Vec2; to: Vec2; dashed?: true }

export const MAX_SHAPES = 400;
const LIMIT = 1e5;
/** The arrowhead: its length and half its width, sheet units. */
export const ARROW = { length: 14, half: 6 };

/** A point of a shape, rounded to a tenth of a sheet unit. */
export function shapePoint(value: unknown, what: string): Vec2 {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMIT)) throw new Error(`A shape's ${what} is [x, y] with finite numbers within ±${LIMIT}.`);
  return [Math.round(value[0] * 10) / 10, Math.round(value[1] * 10) / 10];
}

/** The two short strokes of an arrow's head, at `to`, as lines from the tip. */
export function arrowHead(from: Vec2, to: Vec2): [Vec2, Vec2] {
  const dx = to[0] - from[0], dy = to[1] - from[1], length = Math.hypot(dx, dy) || 1;
  const ux = dx / length, uy = dy / length;
  const back: Vec2 = [to[0] - ux * ARROW.length, to[1] - uy * ARROW.length];
  return [[back[0] - uy * ARROW.half, back[1] + ux * ARROW.half], [back[0] + uy * ARROW.half, back[1] - ux * ARROW.half]];
}

/** The rectangle a shape takes on the sheet. */
export function shapeBox(shape: Pick<SheetShape, 'from' | 'to'>): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: Math.min(shape.from[0], shape.to[0]), y0: Math.min(shape.from[1], shape.to[1]), x1: Math.max(shape.from[0], shape.to[0]), y1: Math.max(shape.from[1], shape.to[1]) };
}

/** A page's shapes as a file holds them: checked, or an actionable error. */
export function normalizeShapes(raw: unknown, where: string): SheetShape[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`The shapes of ${where} must be a list.`);
  if (raw.length > MAX_SHAPES) throw new Error(`A page holds at most ${MAX_SHAPES} shapes (${where}).`);
  const ids = new Set<string>();
  const shapes = raw.map((item): SheetShape => {
    const shape = item as Partial<SheetShape> | null;
    if (!shape || typeof shape.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(shape.id)) throw new Error(`A shape of ${where} needs an id of letters and digits.`);
    if (ids.has(shape.id)) throw new Error(`Shape ${shape.id} is repeated on ${where}.`);
    ids.add(shape.id);
    if (!SHAPE_KINDS.includes(shape.kind as ShapeKind)) throw new Error(`Shape ${shape.id} of ${where} is a line, an arrow or a rect.`);
    return { id: shape.id, kind: shape.kind as ShapeKind, from: shapePoint(shape.from, 'from'), to: shapePoint(shape.to, 'to'), ...(shape.dashed === true ? { dashed: true as const } : {}) };
  });
  return shapes.length ? shapes : undefined;
}
