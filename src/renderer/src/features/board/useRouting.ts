import { useState } from 'react';
import type { PcbPad } from '@core/pcb';
import type { PcbSide, Vec2 } from '@core/types';
import { dispatch, useApp } from '@/state/store';

/** A stretch of the trace being drawn that stays on one layer. */
interface Stretch {
  layer: PcbSide;
  points: Vec2[];
}

export interface Draft {
  netId: string;
  net: string;
  /** Finished stretches (each ended by a via) and the one being drawn, last. */
  stretches: Stretch[];
}

export interface Routing {
  draft: Draft | null;
  /** The layer new copper goes on. */
  layer: PcbSide;
  setLayer(layer: PcbSide): void;
  /** A pad was clicked: starts a trace on its net, or finishes the one being drawn. */
  pad(pad: PcbPad): void;
  /** The board was clicked: a corner of the trace. */
  corner(at: Vec2): void;
  /** Drops a via at the last corner and carries on on the other layer. */
  via(): void;
  /** Stores what has been drawn so far. */
  finish(end?: Vec2): void;
  cancel(): void;
}

/**
 * Drawing copper by hand: pad → corners → pad, with a via wherever the trace changes
 * layer. What is drawn stays local until it is finished; then it is stored as traces
 * and vias of the pad's net.
 */
export function useRouting(width: number): Routing {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [layer, setLayer] = useState<PcbSide>('top');
  const toast = useApp((s) => s.toast);
  const current = (d: Draft) => d.stretches[d.stretches.length - 1];

  const finish = (end?: Vec2) => {
    if (!draft) return;
    setDraft(null);
    const stretches = draft.stretches.map((s, i) => (end && i === draft.stretches.length - 1 ? { ...s, points: [...s.points, end] } : s));
    // shortcut: a trace with vias is stored as several commands (several undo steps); give the core one "polyline with layer changes" command if that ever annoys.
    stretches.forEach((s, i) => {
      if (s.points.length >= 2) void dispatch({ type: 'pcb.trace.add', net: draft.netId, points: s.points, layer: s.layer, width });
      if (i < stretches.length - 1) void dispatch({ type: 'pcb.via.add', net: draft.netId, at: s.points[s.points.length - 1] });
    });
  };

  return {
    draft,
    layer,
    setLayer,
    finish,
    cancel: () => setDraft(null),
    pad(pad) {
      const at: Vec2 = [pad.x, pad.y];
      if (!draft) {
        if (!pad.netId || !pad.net) return toast('info', `${pad.partId}.${pad.pinId} is not wired — connect it in Schematic first.`);
        return setDraft({ netId: pad.netId, net: pad.net, stretches: [{ layer, points: [at] }] });
      }
      if (pad.netId !== draft.netId) return toast('error', `That pad is on ${pad.net ?? 'no net'}; this trace belongs to ${draft.net}.`);
      finish(at);
    },
    corner(at) {
      if (!draft) return;
      const last = current(draft);
      setDraft({ ...draft, stretches: [...draft.stretches.slice(0, -1), { ...last, points: [...last.points, at] }] });
    },
    via() {
      if (!draft) return;
      const last = current(draft);
      const other: PcbSide = last.layer === 'top' ? 'bottom' : 'top';
      setLayer(other);
      setDraft({ ...draft, stretches: [...draft.stretches, { layer: other, points: [last.points[last.points.length - 1]] }] });
    },
  };
}
