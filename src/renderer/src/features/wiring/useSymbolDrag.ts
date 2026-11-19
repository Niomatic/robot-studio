import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import type { PinRef } from '@core/types';
import { dispatch } from '@/state/store';

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

type Offsets = Record<string, { dx: number; dy: number }>;
type Places = Record<string, { x: number; y: number; units?: Offsets }>;

/** One sub-component dragged alone (brief 166, S3g): its number, and where each of the part's sub-components stood from the first. */
export interface UnitGrab { index: number; offsets: { index: number; dx: number; dy: number }[] }

/**
 * Dragging symbols across the sheet: the one grabbed, or every selected symbol with it. They follow on the grid,
 * keeping where they stand to each other, and their places are stored on release as one step. A sub-component of a
 * part drawn in several boxes is dragged alone: the others keep their places.
 */
export function useSymbolDrag(scale: number) {
  // Where each moved symbol stands now; null while nothing is dragged.
  const [moved, setMoved] = useState<Places | null>(null);
  const start = useRef<{ clientX: number; clientY: number; grabbed: string; from: Places; unit?: UnitGrab } | null>(null);
  // Where the last pointer move put them, and how far: a release can come before the render of that move.
  const latest = useRef<{ places: Places; dx: number; dy: number } | null>(null);
  const shift = () => latest.current && start.current ? { dx: latest.current.dx, dy: latest.current.dy } : { dx: 0, dy: 0 };
  /** Where a part stands with one of its sub-components moved by dx, dy: the first moves the part, the others stay put. */
  const unitMoved = (place: { x: number; y: number }, unit: UnitGrab, dx: number, dy: number) => {
    const first = unit.index === unit.offsets[0].index;
    const units = Object.fromEntries(unit.offsets.slice(1).map((item) => [String(item.index), item.index === unit.index ? { dx: item.dx + dx, dy: item.dy + dy } : first ? { dx: item.dx - dx, dy: item.dy - dy } : { dx: item.dx, dy: item.dy }]));
    return { x: place.x + (first ? dx : 0), y: place.y + (first ? dy : 0), units };
  };
  return {
    moved,
    /** The symbols being dragged, and how far they are from where they stood. */
    get ids(): string[] { return start.current ? Object.keys(start.current.from) : []; },
    get offset() { return shift(); },
    /** The sub-component being dragged alone, if one is. */
    get unit(): number | undefined { return start.current?.unit?.index; },
    cancel() { start.current = null; latest.current = null; setMoved(null); },
    /** `from` holds the grabbed symbol and every symbol dragged with it, where each stands; `unit` drags one sub-component of it alone. */
    begin(e: ReactPointerEvent, grabbed: string, from: Places, unit?: UnitGrab) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      start.current = { clientX: e.clientX, clientY: e.clientY, grabbed, from, ...(unit ? { unit } : {}) };
      latest.current = { places: from, dx: 0, dy: 0 };
      setMoved(from);
    },
    /** True while symbols are being dragged. */
    move(e: ReactPointerEvent): boolean {
      const s = start.current, now = latest.current;
      if (!s || !now) return false;
      const at = s.from[s.grabbed];
      const grab = s.unit ? s.unit.offsets.find((item) => item.index === s.unit!.index)! : { dx: 0, dy: 0 };
      const ox = at.x + grab.dx, oy = at.y + grab.dy;
      const dx = snap(ox + (e.clientX - s.clientX) / scale) - ox, dy = snap(oy + (e.clientY - s.clientY) / scale) - oy;
      if (dx === now.dx && dy === now.dy) return true;
      const places = s.unit ? { [s.grabbed]: unitMoved(at, s.unit, dx, dy) } : Object.fromEntries(Object.entries(s.from).map(([id, place]) => [id, { ...place, x: place.x + dx, y: place.y + dy }]));
      latest.current = { places, dx, dy };
      setMoved(places);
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
      if (s.unit) {
        const grab = s.unit.offsets.find((item) => item.index === s.unit!.index)!, at = s.from[s.grabbed];
        void dispatch({ type: 'schematic.unit.move', id: s.grabbed, unit: s.unit.index, x: at.x + grab.dx + dx, y: at.y + grab.dy + dy, connect });
      } else if (ids.length > 1) void dispatch({ type: 'schematic.shift', ids, dx, dy, connect });
      else if (connect.length) void dispatch({ type: 'schematic.move', id: ids[0], x: now.places[ids[0]].x, y: now.places[ids[0]].y, connect });
      else void dispatch({ type: 'part.update', id: ids[0], patch: { schematic: { x: now.places[ids[0]].x, y: now.places[ids[0]].y } } });
      return true;
    },
  };
}
