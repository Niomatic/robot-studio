import type { PointerEvent as ReactPointerEvent } from 'react';
import { arrowHead, type ShapeKind, type SheetShape } from '@core/schematicShapes';
import type { Vec2 } from '@core/types';

const path = (kind: ShapeKind, from: Vec2, to: Vec2) => {
  if (kind === 'rect') return `M${from[0]},${from[1]}H${to[0]}V${to[1]}H${from[0]}Z`;
  const line = `M${from[0]},${from[1]}L${to[0]},${to[1]}`;
  if (kind === 'line') return line;
  const [left, right] = arrowHead(from, to);
  return `${line}M${left[0]},${left[1]}L${to[0]},${to[1]}L${right[0]},${right[1]}`;
};

/**
 * The lines, arrows and rectangles of a page (brief 166, S2): picked, dragged and opened where they lie, as the notes are.
 * A wide invisible stroke round each takes the pointer, so a thin line is easy to pick.
 */
export function SheetShapes({ shapes, selected, moving, onGrab }: { shapes: readonly SheetShape[]; selected: string | null; moving: { id: string; dx: number; dy: number } | null; onGrab(e: ReactPointerEvent, shape: SheetShape): void }) {
  return <g className="sheet-shapes">{shapes.map((shape) => {
    const by = moving?.id === shape.id ? [moving.dx, moving.dy] : [0, 0];
    const from: Vec2 = [shape.from[0] + by[0], shape.from[1] + by[1]], to: Vec2 = [shape.to[0] + by[0], shape.to[1] + by[1]];
    const d = path(shape.kind, from, to);
    return <g key={shape.id} className={`sheet-shape ${shape.kind} ${shape.dashed ? 'dashed' : ''} ${selected === shape.id ? 'selected' : ''}`} data-shape-id={shape.id} onPointerDown={(e) => onGrab(e, shape)}>
      <path className="sheet-shape-hit" d={d} />
      <path className="sheet-shape-line" d={d} />
    </g>;
  })}</g>;
}

/** The shape being drawn, from its first point to the pointer. */
export function ShapePreview({ kind, from, to }: { kind: ShapeKind; from: Vec2; to: Vec2 }) {
  return <path className="sheet-shape-preview" d={path(kind, from, to)} />;
}
