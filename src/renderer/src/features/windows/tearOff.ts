import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { WindowView } from '@core/windows';
import { useApp } from '@/state/store';
import './windows.css';

/** How far the cursor has to leave where a thing lives before letting go makes it a window. */
const REACH = 28;
/** Less travel than this is a click. */
const SLOP = 6;

/**
 * Dragging a thing out of where it lives makes it a window of its own (brief 115): a
 * place out of the top bar, a source file out of the file list. Spread the result over
 * the element — `<button {...tearOff({ place }, 'Schematic', '.topbar')}>`; `home` is the
 * selector of the area the cursor has to leave. A plain click still clicks; Shift+click
 * takes the thing out without a drag, for whoever cannot drag.
 */
export function tearOff(view: WindowView, label: string, home: string) {
  /** A button inside the thing (a row's "Delete") is pressed for itself: it neither drags the thing nor takes it out. */
  const onInner = (e: { target: EventTarget; currentTarget: Element }) => {
    const inner = (e.target as Element).closest('button, input, select, textarea, a');
    return !!inner && inner !== e.currentTarget;
  };
  return {
    onClickCapture(click: ReactMouseEvent<HTMLElement>) {
      if (!click.shiftKey || onInner(click)) return;
      click.stopPropagation();
      click.preventDefault();
      useApp.getState().openWindow(view);
    },
    onPointerDown(down: ReactPointerEvent<HTMLElement>) {
      const el = down.currentTarget;
      if (down.button !== 0 || onInner(down)) return;
      const { pointerId } = down;
      const from = { x: down.clientX, y: down.clientY };
      const area = (el.closest(home) ?? el).getBoundingClientRect();
      const isOut = (e: PointerEvent) => e.clientX < area.left - REACH || e.clientX > area.right + REACH || e.clientY < area.top - REACH || e.clientY > area.bottom + REACH;
      let ghost: HTMLElement | null = null;

      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        if (!ghost) {
          if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < SLOP) return;
          // Captured, the pointer keeps reporting — also from outside the window, on another monitor. Not before: a click stays a click.
          try {
            el.setPointerCapture(pointerId);
          } catch {
            // The pointer is gone already: the drag goes on inside the window only.
          }
          ghost =document.body.appendChild(document.createElement('div'));
          ghost.className = 'tear-ghost';
          ghost.textContent = label;
        }
        ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 14}px)`;
        ghost.classList.toggle('out', isOut(e));
      };
      const end = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (!ghost) return;
        ghost.remove();
        // The click that ends a drag is not a click on the thing.
        const swallow = (click: Event) => {
          click.stopPropagation();
          click.preventDefault();
        };
        el.addEventListener('click', swallow, { capture: true, once: true });
        window.setTimeout(() => el.removeEventListener('click', swallow, true), 0);
        if (e.type === 'pointerup' && isOut(e)) useApp.getState().openWindow(view, { x: e.screenX, y: e.screenY });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
  };
}
