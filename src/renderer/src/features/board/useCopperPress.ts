import { useRef } from 'react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Vec2 } from '@core/types';
import type { CopperHandle } from './copperHandles';
import type { CopperEditEnd, CopperGesture } from './useNativeCopperDrag';

interface Edit {
  begin(id: string, at: Vec2, options: { gesture: CopperGesture; layer: PcbCopperLayer }): Promise<boolean>;
  finish(at?: Vec2, options?: { cancelOnReject?: boolean }): Promise<CopperEditEnd | null>;
}
export interface CopperPress { id: string; netId: string; handle: CopperHandle; gesture: CopperGesture; layer: PcbCopperLayer; at: Vec2; x: number; y: number }

/**
 * A press on copper with Select (brief 152), as in Altium: let go where it was pressed and it is a click that
 * selects; moved more than 3 px it becomes KiCad's own edit of that copper, stored when the button is let go.
 */
export function useCopperPress(edit: Edit) {
  const press = useRef<(CopperPress & { started?: Promise<boolean> }) | null>(null), dragged = useRef(false);
  return {
    down(value: CopperPress) { press.current = value; dragged.current = false; },
    /** While a press owns the pointer: 'started' on the move that turns it into an edit. */
    move(event: { clientX: number; clientY: number }): 'started' | 'pressing' | null {
      const current = press.current;
      if (!current) return null;
      if (current.started || Math.hypot(event.clientX - current.x, event.clientY - current.y) <= 3) return 'pressing';
      dragged.current = true;
      current.started = edit.begin(current.id, current.at, { gesture: current.gesture, layer: current.layer });
      return 'started';
    },
    active: () => !!press.current,
    /** Lets go: null for a click, else how the edit ended. */
    async up(at: Vec2): Promise<{ end: CopperEditEnd | null; press: CopperPress } | null> {
      const current = press.current;
      press.current = null;
      if (!current?.started) return null;
      // The click this release makes comes in the same task; a later click is the person's own.
      setTimeout(() => { dragged.current = false; }, 0);
      return { end: await current.started ? await edit.finish(at, { cancelOnReject: true }) : null, press: current };
    },
    /** The click that ends a drag selects nothing. */
    takeDrag() { const value = dragged.current; dragged.current = false; return value; },
    clear() { press.current = null; },
  };
}
