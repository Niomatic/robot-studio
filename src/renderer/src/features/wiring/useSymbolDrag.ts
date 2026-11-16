import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import type { PinRef } from '@core/types';
import { dispatch } from '@/state/store';

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

type Places = Record<string, { x: number; y: number }>;

/**
 * Dragging symbols across the sheet: the one grabbed, or every selected symbol with it. They follow on the grid,
 * keeping where they stand to each other, and their places are stored on release as one step.
 */
export function useSymbolDrag(scale: number) {
  // Where each moved symbol stands now; null while nothing is dragged.
  const [moved, setMoved] = useState<Places | null>(null);
  const start = useRef<{ clientX: number; clientY: number; grabbed: string; from: Places } | null>(null);
  // Where the last pointer move put them: a release can come before the render of that move.
  const latest = useRef<Places | null>(null);
  const shift = () => {
    const s = start.current, now = latest.current;
    if (!s || !now) return { dx: 0, dy: 0 };
    return { dx: now[s.grabbed].x - s.from[s.grabbed].x, dy: now[s.grabbed].y - s.from[s.grabbed].y };
  };
  return {
    moved,
    /** The symbols being dragged, and how far they are from where they stood. */
    get ids(): string[] { return start.current ? Object.keys(start.current.from) : []; },
    get offset() { return shift(); },
    cancel() { start.current = null; latest.current = null; setMoved(null); },
    /** `from` holds the grabbed symbol and every symbol dragged with it, where each stands. */
    begin(e: ReactPointerEvent, grabbed: string, from: Places) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      start.current = { clientX: e.clientX, clientY: e.clientY, grabbed, from };
      latest.current = from;
      setMoved(from);
    },
    /** True while symbols are being dragged. */
    move(e: ReactPointerEvent): boolean {
      const s = start.current, now = latest.current;
      if (!s || !now) return false;
      const at = s.from[s.grabbed];
      const dx = snap(at.x + (e.clientX - s.clientX) / scale) - at.x, dy = snap(at.y + (e.clientY - s.clientY) / scale) - at.y;
      if (dx === now[s.grabbed].x - at.x && dy === now[s.grabbed].y - at.y) return true;
      latest.current = Object.fromEntries(Object.entries(s.from).map(([id, place]) => [id, { x: place.x + dx, y: place.y + dy }]));
      setMoved(latest.current);
      return true;
    },
    /** Stores the new places — and, as the same step, joins the pins that came to rest on a pin or a wire (brief 136). */
    end(connect: PinRef[][] = []): boolean {
      const s = start.current, now = latest.current;
      const { dx, dy } = shift();
      start.current = null;
      latest.current = null;
      if (!s || !now) return false;
      setMoved(null);
      if (!dx && !dy) return true;
      const ids = Object.keys(s.from);
      if (ids.length > 1) void dispatch({ type: 'schematic.shift', ids, dx, dy, connect });
      else if (connect.length) void dispatch({ type: 'schematic.move', id: ids[0], x: now[ids[0]].x, y: now[ids[0]].y, connect });
      else void dispatch({ type: 'part.update', id: ids[0], patch: { schematic: { x: now[ids[0]].x, y: now[ids[0]].y } } });
      return true;
    },
  };
}
