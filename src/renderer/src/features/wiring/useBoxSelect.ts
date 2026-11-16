import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Vec2 } from '@core/types';

export interface SelectBox { x0: number; y0: number; x1: number; y1: number; crossing: boolean }

/** Whether a symbol's body is taken by a box: wholly inside it, or — dragged right to left, a crossing box — touching it. */
export function boxTakes(box: SelectBox, body: { x0: number; y0: number; x1: number; y1: number }): boolean {
  const [x0, x1] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)], [y0, y1] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
  return box.crossing
    ? body.x0 < x1 && body.x1 > x0 && body.y0 < y1 && body.y1 > y0
    : body.x0 >= x0 && body.x1 <= x1 && body.y0 >= y0 && body.y1 <= y1;
}

/**
 * A drag on the empty sheet draws a box that selects (Altium's, KiCad's): left to right it takes what is wholly inside,
 * right to left whatever it touches. A press that does not move is a click on the sheet.
 */
export function useBoxSelect(toSheet: (clientX: number, clientY: number) => Vec2) {
  const [box, setBox] = useState<SelectBox | null>(null);
  const start = useRef<{ clientX: number; clientY: number; at: Vec2; additive: boolean } | null>(null);
  // The box as the last pointer move left it: a release can come before the render of that move.
  const latest = useRef<SelectBox | null>(null);
  return {
    box,
    begin(e: ReactPointerEvent) {
      try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* still drawn while the pointer is over the sheet */ }
      start.current = { clientX: e.clientX, clientY: e.clientY, at: toSheet(e.clientX, e.clientY), additive: e.shiftKey || e.ctrlKey || e.metaKey };
      latest.current = null;
      setBox(null);
    },
    /** True while a box is being drawn (or might be: the press has not moved yet). */
    move(e: ReactPointerEvent): boolean {
      const s = start.current;
      if (!s) return false;
      if (!latest.current && Math.abs(e.clientX - s.clientX) + Math.abs(e.clientY - s.clientY) <= 3) return true;
      const [x, y] = toSheet(e.clientX, e.clientY);
      latest.current = { x0: s.at[0], y0: s.at[1], x1: x, y1: y, crossing: x < s.at[0] };
      setBox(latest.current);
      return true;
    },
    cancel() { start.current = null; latest.current = null; setBox(null); },
    /** The box let go, with whether it adds to the selection; "click" when the press never moved; null when none was drawn. */
    end(): { box: SelectBox; additive: boolean } | { click: true; additive: boolean } | null {
      const s = start.current;
      start.current = null;
      if (!s) return null;
      const drawn = latest.current;
      latest.current = null;
      setBox(null);
      return drawn ? { box: drawn, additive: s.additive } : { click: true, additive: s.additive };
    },
  };
}
