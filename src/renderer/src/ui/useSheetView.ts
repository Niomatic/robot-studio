import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject, type WheelEvent } from 'react';
import type { Vec2 } from '@core/types';
import { settingNow } from '@/state/settings';

export interface SheetPlace {
  x: number;
  y: number;
  /** Pixels per sheet unit. */
  k: number;
}

interface Pan {
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  moved: boolean;
  /** Started by the wheel pressed: a pan, never a click. */
  middle?: boolean;
}

export interface SheetView {
  ref: RefObject<SVGSVGElement | null>;
  view: SheetPlace;
  setView(view: SheetPlace): void;
  /** The `transform` of the group everything on the sheet is drawn in. */
  transform: string;
  /** A window position as a sheet position. */
  toSheet(clientX: number, clientY: number): Vec2;
  onWheel(e: WheelEvent): void;
  /** Frames a rectangle of the sheet, leaving room for panels that float over the view. */
  fit(width: number, height: number, margin?: { left?: number; right?: number; top?: number; bottom?: number }): void;
  /** Pointer-down on the background starts a pan; with `right`, the right button pans too (a drag that never moves is still a right-click). */
  beginPan(e: ReactPointerEvent, right?: boolean): void;
  /** Call on every pointer move; true while a pan is under way. */
  movePan(e: ReactPointerEvent): boolean;
  /** Ends a pan: "click" when the pointer never really moved, "pan" when it did, null when none was under way. */
  endPan(): 'click' | 'pan' | null;
}

/**
 * Pan and zoom of a flat drawing (the wiring sheet, the board). `remembered` is a
 * module-level object of the place: the view comes back where it was left.
 */
export function useSheetView(remembered: SheetPlace, zoom: { min: number; max: number }): SheetView {
  const ref = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<SheetPlace>({ x: remembered.x, y: remembered.y, k: remembered.k });
  const pan = useRef<Pan | null>(null);
  const latest = useRef(view);
  latest.current = view;

  useEffect(() => {
    Object.assign(remembered, view);
  }, [remembered, view]);

  // The wheel pressed and dragged pans, wherever it is pressed (brief 122): it is claimed before anything on the
  // sheet sees it, so a symbol, a wire or a footprint under the pointer is never clicked or dragged by it.
  // Bound after every commit, so it follows the sheet element whatever re-mounts it (a few listeners, no cost).
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    const down = (e: PointerEvent) => {
      if (e.button !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      try { sheet.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be captured still pans while it is over the sheet */ }
      pan.current = { startX: e.clientX, startY: e.clientY, origX: latest.current.x, origY: latest.current.y, moved: false, middle: true };
    };
    sheet.addEventListener('pointerdown', down, true);
    return () => sheet.removeEventListener('pointerdown', down, true);
  });

  return {
    ref,
    view,
    setView,
    transform: `translate(${view.x},${view.y}) scale(${view.k})`,
    toSheet(clientX, clientY) {
      const r = ref.current!.getBoundingClientRect();
      return [(clientX - r.left - view.x) / view.k, (clientY - r.top - view.y) / view.k];
    },
    onWheel(e) {
      const r = ref.current!.getBoundingClientRect();
      const [px, py] = [e.clientX - r.left, e.clientY - r.top];
      // The wheel forward zooms in, or out when the person's settings say so (brief 177).
      const k = Math.min(zoom.max, Math.max(zoom.min, view.k * Math.exp(-e.deltaY * 0.0015 * (settingNow('general.wheelZoom') === 'out' ? -1 : 1))));
      setView({ k, x: px - ((px - view.x) / view.k) * k, y: py - ((py - view.y) / view.k) * k });
    },
    fit(width, height, margin = {}) {
      const r = ref.current?.getBoundingClientRect();
      if (!r?.width || !width || !height) return;
      const { left = 24, right = 24, top = 64, bottom = 56 } = margin;
      const k = Math.min(zoom.max, Math.max(zoom.min, Math.min((r.width - left - right) / width, (r.height - top - bottom) / height)));
      setView({ k, x: left + (r.width - left - right - width * k) / 2, y: top + (r.height - top - bottom - height * k) / 2 });
    },
    beginPan(e, right = false) {
      if (e.button !== 0 && e.button !== 1 && !(right && e.button === 2)) return;
      try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be captured still pans while it is over the sheet */ }
      pan.current = { startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y, moved: false };
    },
    movePan(e) {
      const p = pan.current;
      if (!p) return false;
      const [dx, dy] = [e.clientX - p.startX, e.clientY - p.startY];
      if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
      if (p.moved) setView((v) => ({ ...v, x: p.origX + dx, y: p.origY + dy }));
      return true;
    },
    endPan() {
      const p = pan.current;
      pan.current = null;
      return p ? (p.moved || p.middle ? 'pan' : 'click') : null;
    },
  };
}
