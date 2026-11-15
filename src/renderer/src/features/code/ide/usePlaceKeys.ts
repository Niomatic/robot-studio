import { useEffect, type RefObject } from 'react';
import { placeActionOf } from '../model/keymap';
import { runAction } from './actions';

/** Two taps of Shift within this long open Search Everywhere. */
const DOUBLE_TAP_MS = 400;

/**
 * The place's own keys (brief 116): taken on the way down, before the editor sees them, so
 * JetBrains' keys work wherever the focus is in the place. Editing keys stay with the editor
 * (bound in Monaco); a popup keeps its own keys (it lives outside the place).
 */
export function usePlaceKeys(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let shiftClean = false;
    let lastShift = 0;
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        shiftClean = !e.repeat;
        return;
      }
      shiftClean = false;
      lastShift = 0;
      // A field of a tool window (a new file's name, the serial line) types freely, Escape aside.
      const target = e.target as HTMLElement | null;
      if (target?.matches('input, textarea, select') && !target.closest('.monaco-editor') && !e.altKey && !/^F\d+$/.test(e.code)) return;
      const action = placeActionOf(e);
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      runAction(action);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== 'Shift' || !shiftClean) return;
      shiftClean = false;
      const now = performance.now();
      if (now - lastShift < DOUBLE_TAP_MS) {
        lastShift = 0;
        runAction('searchEverywhere');
      } else lastShift = now;
    };
    el.addEventListener('keydown', down, true);
    el.addEventListener('keyup', up, true);
    return () => {
      el.removeEventListener('keydown', down, true);
      el.removeEventListener('keyup', up, true);
    };
  }, [root]);
}
