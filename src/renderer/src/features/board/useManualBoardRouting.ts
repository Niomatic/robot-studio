import { useEffect, useMemo, useRef, useState } from 'react';
import { projectForBoard } from '@core/boards';
import { pcbRoutingSource } from '@core/pcbRoutingSource';
import { pcbNetRules } from '@core/pcbNetRules';
import { type PcbCopperLayer } from '@core/pcbConfiguration';
import { pcbPads, type PcbPad } from '@core/pcb';
import { pcbTraceAnchor } from '@core/pcbRouteAnchor';
import type { Vec2 } from '@core/types';
import { request, useApp, useLookup } from '@/state/store';
import { boardInteractionConflict } from './boardEditSource';
import { appendRouteLeg, routePayload, transitionRouteLayer, type BoardPathDraft } from './boardRouteDraft';
import { useBoardRouteCheck, type RouteCheckResult } from './useBoardRouteCheck';
export type { BoardPathDraft } from './boardRouteDraft';

/** Checked copper, including all layer transitions, commits as one atomic Undo step. */
export function useManualBoardRouting(boardId: string, cursor: Vec2 | null) {
  const project = useApp((s) => s.project), view = useApp((s) => s.pcbView), setPcbView = useApp((s) => s.setPcbView);
  const lookup = useLookup();
  const [draft, setDraft] = useState<BoardPathDraft | null>(null), [saving, setSaving] = useState(false);
  const current = useRef<BoardPathDraft | null>(null), history = useRef<BoardPathDraft[]>([]), mounted = useRef(true), busy = useRef(false);
  const update = (value: BoardPathDraft | null) => { current.current = value; setDraft(value); };
  const cancel = () => { history.current = []; update(null); };
  const remember = (value: BoardPathDraft) => { if (current.current) history.current.push(current.current); update(value); };
  const conflict = (d: BoardPathDraft): string | null => {
    const state = useApp.getState(), latest = state.project;
    const problem = boardInteractionConflict(latest, d.source, state.boardId, state.pcbView.mode) ?? (state.pcbView.activeLayer !== d.stretches[d.stretches.length - 1].layer ? 'The active layer changed. The unfinished route was cancelled.' : null);
    if (problem || !latest) return problem;
    try { return pcbRoutingSource(projectForBoard(latest, d.source.boardId), lookup, d.netId) === d.expectedSource ? null : 'The board, pads or net changed. The unfinished route was cancelled.'; }
    catch { return 'The board or net is no longer available. The unfinished route was cancelled.'; }
  };
  useEffect(() => { const d = current.current; if (d) { const reason = conflict(d); if (reason) { cancel(); useApp.getState().toast('info', reason); } } }, [project, lookup, view.activeLayer]);
  useEffect(() => {
    const d = current.current;
    if (!d || !project) return;
    const width = view.routeWidth ?? pcbNetRules(projectForBoard(project, boardId), lookup, d.netId).trackWidth;
    if (d.width !== width) update({ ...d, width });
  }, [view.routeWidth, project, lookup, boardId]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const preview = useMemo(() => draft && cursor ? { ...draft, stretches: appendRouteLeg(draft.stretches, cursor, view) } : draft, [draft, cursor, view.routeMode, view.routeAlternate]);
  const check = useBoardRouteCheck(preview, project);
  const finish = async (end?: Vec2) => {
    const d = current.current;
    if (!d || busy.current) return;
    const reason = conflict(d);
    if (reason) { cancel(); useApp.getState().toast('info', reason); return; }
    const candidate = end ? { ...d, stretches: appendRouteLeg(d.stretches, end, useApp.getState().pcbView) } : d;
    if (!candidate.stretches.some((stretch) => stretch.points.length >= 2)) return;
    if (end && JSON.stringify(candidate.stretches) !== JSON.stringify(d.stretches)) remember(candidate);
    busy.current = true; setSaving(true);
    try {
      const result = await request<RouteCheckResult>('pcb.path.commit', routePayload(candidate));
      if (!mounted.current) return;
      if (result?.ok) cancel();
      else if (result) { check.reject(result); useApp.getState().toast('error', result.stale ? 'The board changed during checking. Try the route again.' : 'Route not stored. Resolve the marked clearance or width violations.'); }
      else check.reject(null);
    } finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  const setLayer = (next: PcbCopperLayer, at?: Vec2) => {
    if (busy.current) return;
    const d = current.current, latest = useApp.getState().pcbView;
    if (d && d.stretches[d.stretches.length - 1].layer !== next) {
      const last = d.stretches[d.stretches.length - 1], point = at ?? last.points[last.points.length - 1];
      remember({ ...d, stretches: transitionRouteLayer(d, next, point, latest) });
    }
    setPcbView({ activeLayer: next, hiddenLayers: latest.hiddenLayers.filter((item) => item !== next) });
  };
  const begin = (netId: string, point: Vec2, startThrough = false) => {
    if (!project) return;
    const state = useApp.getState(), latest = state.project, source = { projectId: project.id, boardId };
    const stale = boardInteractionConflict(latest, source, state.boardId, state.pcbView.mode);
    if (stale || !latest) return state.toast('info', stale ?? 'The project changed.');
    const local = projectForBoard(latest, boardId), net = local.nets.find((item) => item.id === netId);
    if (!net) return state.toast('info', 'Connect this pin in Schematic before routing it.');
    const width = state.pcbView.routeWidth ?? pcbNetRules(local, lookup, netId).trackWidth;
    history.current = [];
    update({ netId, net: net.name, width, startThrough, source, expectedSource: pcbRoutingSource(local, lookup, netId), stretches: [{ layer: state.pcbView.activeLayer, points: [point] }] });
  };
  return {
    draft, preview, layer: view.activeLayer, saving, cancel, finish, setLayer, ...check,
    canBack: history.current.length > 0,
    back() { if (busy.current) return; const previous = history.current.pop(); if (!previous) return; update({ ...previous, width: current.current?.width ?? previous.width }); const layer = previous.stretches[previous.stretches.length - 1].layer; setPcbView({ activeLayer: layer, hiddenLayers: useApp.getState().pcbView.hiddenLayers.filter((item) => item !== layer) }); },
    flip() { setPcbView({ routeAlternate: !useApp.getState().pcbView.routeAlternate }); },
    pad(pad: PcbPad) {
      if (busy.current || !project) return;
      const latest = useApp.getState().project;
      if (!latest || latest.id !== project.id) return;
      const now = pcbPads(projectForBoard(latest, boardId), lookup).find((item) => item.key === pad.key);
      if (!now || now.netId !== pad.netId || now.x !== pad.x || now.y !== pad.y) return useApp.getState().toast('info', 'The pad changed. Click its current position.');
      if (!pad.netId) return useApp.getState().toast('info', 'Connect this pin in Schematic before routing it.');
      if (current.current && pad.netId !== current.current.netId) return useApp.getState().toast('error', 'Choose copper on ' + current.current.net + ' to finish this route.');
      if (current.current) void finish([pad.x, pad.y]); else begin(pad.netId, [pad.x, pad.y], true);
    },
    copper(id: string, at: Vec2) {
      if (busy.current || !project) return;
      const latest = useApp.getState().project;
      if (!latest || latest.id !== project.id) return;
      const local = projectForBoard(latest, boardId), trace = local.pcb.traces.find((item) => item.id === id), via = local.pcb.vias.find((item) => item.id === id);
      if (!trace && !via) return;
      if (trace && trace.layer !== useApp.getState().pcbView.activeLayer) return useApp.getState().toast('info', 'Activate ' + trace.layer + ' before routing from this track.');
      const netId = (trace ?? via)!.netId, point = trace ? pcbTraceAnchor(trace, at) : via!.at;
      if (current.current && netId !== current.current.netId) return useApp.getState().toast('error', 'Finish on the same net: ' + current.current.net + '.');
      if (current.current) void finish(point); else begin(netId, point, !!via);
    },
    corner(at: Vec2) { const d = current.current; if (!d || busy.current) return; const stretches = appendRouteLeg(d.stretches, at, useApp.getState().pcbView); if (JSON.stringify(stretches) !== JSON.stringify(d.stretches)) remember({ ...d, stretches }); },
    via(at?: Vec2) { if (current.current) setLayer(useApp.getState().pcbView.routeViaLayer, at); },
  };
}
