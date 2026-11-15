import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import type { PinRef } from '@core/types';
import { dispatch } from '@/state/store';

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

interface Moved {
  id: string;
  x: number;
  y: number;
}

/** Dragging a symbol across the sheet: it follows on the grid, and its place is stored on release. */
export function useSymbolDrag(scale: number) {
  const [moved, setMoved] = useState<Moved | null>(null);
  const start = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);
  return {
    moved,
    cancel() { start.current = null; setMoved(null); },
    begin(e: ReactPointerEvent, id: string, at: { x: number; y: number }) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      start.current = { clientX: e.clientX, clientY: e.clientY, x: at.x, y: at.y };
      setMoved({ id, x: at.x, y: at.y });
    },
    /** True while a symbol is being dragged. */
    move(e: ReactPointerEvent): boolean {
      const s = start.current;
      if (!s || !moved) return false;
      setMoved({ id: moved.id, x: snap(s.x + (e.clientX - s.clientX) / scale), y: snap(s.y + (e.clientY - s.clientY) / scale) });
      return true;
    },
    /** Stores the new place — and, as the same step, joins the pins that came to rest on a pin or a wire (brief 136). */
    end(connect: PinRef[][] = []): boolean {
      const s = start.current;
      start.current = null;
      if (!s || !moved) return false;
      setMoved(null);
      if (moved.x === s.x && moved.y === s.y) return true;
      if (connect.length) void dispatch({ type: 'schematic.move', id: moved.id, x: moved.x, y: moved.y, connect });
      else void dispatch({ type: 'part.update', id: moved.id, patch: { schematic: { x: moved.x, y: moved.y } } });
      return true;
    },
  };
}
