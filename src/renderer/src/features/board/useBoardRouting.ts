import { useEffect, useRef, useState } from 'react';
import { projectForBoard } from '@core/boards';
import { pcbRoutingSource } from '@core/pcbRoutingSource';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import { isSupplyNet, pcbPads, type PcbPad } from '@core/pcb';
import type { Vec2 } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { boardInteractionConflict, type BoardEditSource } from './boardEditSource';

export interface BoardPathDraft {
  netId: string;
  net: string;
  width: number;
  source: BoardEditSource;
  expectedSource: string;
  stretches: { layer: PcbCopperLayer; points: Vec2[] }[];
}

/** A complete trace with layer changes is one source-checked command and one Undo. */
export function useBoardRouting(boardId: string) {
  const project = useApp((s) => s.project), layer = useApp((s) => s.pcbView.activeLayer), setPcbView = useApp((s) => s.setPcbView);
  const lookup = useLookup();
  const [draft, setDraft] = useState<BoardPathDraft | null>(null), [saving, setSaving] = useState(false);
  const current = useRef<BoardPathDraft | null>(null), mounted = useRef(true), busy = useRef(false);
  const update = (value: BoardPathDraft | null) => { current.current = value; setDraft(value); };
  const cancel = () => update(null);
  const conflict = (d: BoardPathDraft): string | null => {
    const state = useApp.getState(), latest = state.project;
    const problem = boardInteractionConflict(latest, d.source, state.boardId, state.pcbView.mode) ?? (state.pcbView.activeLayer !== d.stretches[d.stretches.length - 1].layer ? 'The active layer changed. The unfinished route was cancelled.' : null);
    if (problem || !latest) return problem;
    try { return pcbRoutingSource(projectForBoard(latest, d.source.boardId), lookup, d.netId) === d.expectedSource ? null : 'The board, pads or net changed. The unfinished route was cancelled.'; }
    catch { return 'The board or net is no longer available. The unfinished route was cancelled.'; }
  };
  useEffect(() => { const d = current.current; if (d) { const reason = conflict(d) ?? (d.stretches[d.stretches.length - 1].layer !== layer ? 'The active layer changed elsewhere. The unfinished route was cancelled.' : null); if (reason) { cancel(); useApp.getState().toast('info', reason); } } }, [project, lookup, layer]);
  useEffect(() => {
    mounted.current = true;
    const escape = () => cancel();
    window.addEventListener('rs:escape', escape);
    return () => { mounted.current = false; window.removeEventListener('rs:escape', escape); };
  }, []);
  const finish = (end?: Vec2) => {
    const d = current.current;
    if (!d || busy.current) return;
    const reason = conflict(d);
    if (reason) { cancel(); useApp.getState().toast('info', reason); return; }
    const stretches = d.stretches.map((stretch, i) => end && i === d.stretches.length - 1 ? { ...stretch, points: [...stretch.points, end] } : stretch);
    if (!stretches.some((stretch) => stretch.points.length >= 2)) { cancel(); return; }
    cancel(); busy.current = true; setSaving(true);
    void dispatch({ type: 'pcb.path.add', ...d.source, net: d.netId, stretches, width: d.width, expectedSource: d.expectedSource }).finally(() => { busy.current = false; if (mounted.current) setSaving(false); });
  };
  const setLayer = (next: PcbCopperLayer, at?: Vec2) => {
    const d = current.current;
    if (d) {
      const last = d.stretches[d.stretches.length - 1];
      if (last.layer !== next) {
        const point = at ?? last.points[last.points.length - 1];
        const points = at && (point[0] !== last.points[last.points.length - 1][0] || point[1] !== last.points[last.points.length - 1][1]) ? [...last.points, point] : last.points;
        update({ ...d, stretches: [...d.stretches.slice(0, -1), { ...last, points }, { layer: next, points: [point] }] });
      }
    }
    const latest = useApp.getState().pcbView;
    setPcbView({ activeLayer: next, hiddenLayers: latest.hiddenLayers.filter((item) => item !== next) });
  };
  return {
    draft, layer, saving, cancel, finish, setLayer,
    pad(pad: PcbPad) {
      if (busy.current) return;
      const d = current.current, point: Vec2 = [pad.x, pad.y];
      if (d) {
        if (pad.netId !== d.netId) return useApp.getState().toast('error', 'Choose a pad on ' + d.net + ' to finish this route.');
        finish(point); return;
      }
      const latest = useApp.getState().project;
      if (!latest || latest.id !== project?.id) return useApp.getState().toast('info', 'The project changed. Click a pad in the current board.');
      const state = useApp.getState(), source = { projectId: project.id, boardId };
      const stale = boardInteractionConflict(latest, source, state.boardId, state.pcbView.mode);
      if (stale) return state.toast('info', stale);
      if (!pad.netId || !pad.net) return state.toast('info', 'Connect this pin in Schematic before routing it.');
      try {
        const local = projectForBoard(latest, boardId), now = pcbPads(local, lookup).find((item) => item.key === pad.key);
        if (!now || now.netId !== pad.netId || now.x !== pad.x || now.y !== pad.y) return useApp.getState().toast('info', 'This pad changed before routing started. Click its current position.');
        const rules = pcbConfiguration(local.pcb).rules, net = latest.nets.find((item) => item.id === pad.netId);
        const width = net && isSupplyNet(latest, lookup, net) ? rules.powerWidth : rules.signalWidth;
        update({ netId: pad.netId, net: pad.net, width, source: { projectId: project.id, boardId }, expectedSource: pcbRoutingSource(local, lookup, pad.netId), stretches: [{ layer, points: [point] }] });
      }
      catch (cause) { useApp.getState().toast('info', (cause as Error).message); }
    },
    corner(at: Vec2) {
      const d = current.current;
      if (!d) return;
      const last = d.stretches[d.stretches.length - 1], tail = last.points[last.points.length - 1];
      if (at[0] === tail[0] && at[1] === tail[1]) return;
      update({ ...d, stretches: [...d.stretches.slice(0, -1), { ...last, points: [...last.points, at] }] });
    },
    via(at?: Vec2) { const d = current.current; if (d) setLayer(d.stretches[d.stretches.length - 1].layer === 'top' ? 'bottom' : 'top', at); },
  };
}
