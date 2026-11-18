import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import { NOTE, noteBox, type SchematicNote } from '@core/schematicNotes';
import type { Vec2 } from '@core/types';

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

/** Dragging a note on the sheet: where it would go while the button is down, on the grid. */
export function useNoteDrag(toSheet: (x: number, y: number) => Vec2) {
  const [moving, setMoving] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const start = useRef<{ id: string; at: Vec2 } | null>(null);
  return {
    moving,
    begin(e: ReactPointerEvent, id: string) { start.current = { id, at: toSheet(e.clientX, e.clientY) }; setMoving({ id, dx: 0, dy: 0 }); },
    move(e: ReactPointerEvent): boolean {
      if (!start.current) return false;
      const [x, y] = toSheet(e.clientX, e.clientY);
      setMoving({ id: start.current.id, dx: snap(x - start.current.at[0]), dy: snap(y - start.current.at[1]) });
      return true;
    },
    /** Ends the drag: what moved and by how much, or null when no note was being dragged. */
    end(): { id: string; dx: number; dy: number } | null {
      const was = start.current && moving;
      start.current = null;
      setMoving(null);
      return was || null;
    },
    cancel() { start.current = null; setMoving(null); },
  };
}

/** The notes of a page (brief 166): text in lines, a frame round it when it has one; picked, dragged and opened where it lies. */
export function SheetNotes({ notes, selected, moving, onGrab }: { notes: readonly SchematicNote[]; selected: string | null; moving: { id: string; dx: number; dy: number } | null; onGrab(e: ReactPointerEvent, note: SchematicNote): void }) {
  return <g className="sheet-notes">{notes.map((note) => {
    const at = moving?.id === note.id ? { ...note, x: note.x + moving.dx, y: note.y + moving.dy } : note;
    const box = noteBox(at);
    return <g key={note.id} className={`sheet-note ${selected === note.id ? 'selected' : ''} ${note.frame ? 'framed' : ''}`} data-note-id={note.id} onPointerDown={(e) => onGrab(e, note)}>
      <rect className="sheet-note-box" x={box.x0} y={box.y0} width={box.x1 - box.x0} height={box.y1 - box.y0} rx={2} />
      <text x={at.x} y={at.y + NOTE.size} fontSize={NOTE.size}>{at.text.split('\n').map((line, i) => <tspan key={i} x={at.x} dy={i ? NOTE.line : 0}>{line || ' '}</tspan>)}</text>
    </g>;
  })}</g>;
}
