import { useEffect, useMemo, useRef, useState } from 'react';
import { projectForBoard } from '@core/boards';
import { pcbPads, type PcbPad } from '@core/pcb';
import { type PcbCopperLayer } from '@core/pcbConfiguration';
import { pcbTraceAnchor } from '@core/pcbRouteAnchor';
import { pcbNetRules } from '@core/pcbNetRules';
import type { DrcFinding } from '@core/boardCircuit';
import type { NativeRouteMode, NativeRouteOperation, NativeRouteReply, NativeRouteTuning } from '@core/pcbNativeRouting';
import type { Vec2 } from '@core/types';
import { client } from '@/state/api';
import { useApp, useLookup } from '@/state/store';
import type { BoardPathDraft } from './boardRouteDraft';
import { NativeRouteClient } from './NativeRouteClient';
import { nativeChangedCopper, nativeCopperAnchor, nativeEmptyHeadAt } from './nativeRoutingAnchor';
import { nativeRouteIntent } from './nativeRouteIntent';
import { NOTHING_CHANGED } from '@/ui/stable';

type NativeDraft = BoardPathDraft & { mode: NativeRouteMode; anchorId: string; tuning?: NativeRouteTuning };

/** The canvas displays native candidate copper; only Finish can write the shared project. */
export function useNativeBoardRouting(boardId: string, cursor: Vec2 | null) {
  const project = useApp((s) => s.project), revision = useApp((s) => s.revision), view = useApp((s) => s.pcbView), changeView = useApp((s) => s.setPcbView);
  const lookup = useLookup();
  const [draft, setDraft] = useState<NativeDraft | null>(null), [reply, setReply] = useState<NativeRouteReply | null>(null);
  const [saving, setSaving] = useState(false), [steps, setSteps] = useState(0), [problems, setProblems] = useState<DrcFinding[]>([]), [error, setError] = useState(false);
  const route = useRef<NativeRouteClient | null>(null), context = useRef<NativeDraft | null>(null), latest = useRef<NativeRouteReply | null>(null), busy = useRef(false), mounted = useRef(true), sourceLookup = useRef(lookup), routedLayer = useRef(view.activeLayer);
  const rejectedAt = useRef<Vec2 | null>(null);
  const clear = () => { context.current = null; latest.current = null; rejectedAt.current = null; if (mounted.current) { setDraft(null); setReply(null); setSteps(0); setProblems([]); setError(false); } };
  const cancel = () => { route.current?.close(); route.current = null; clear(); };
  const accept = (value: NativeRouteReply) => { latest.current = value; setReply(value); setError(false); setProblems(value.problems ?? []); };
  const fail = (cause: unknown) => { if (mounted.current) { setError(true); useApp.getState().toast('error', cause instanceof Error ? cause.message : String(cause)); } };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; route.current?.close(); route.current = null; }; }, []);
  useEffect(() => {
    if (!context.current || busy.current) return;
    const state = useApp.getState();
    if (state.pcbView.routeOperation !== context.current.mode) { cancel(); return; }
    if (state.pcbView.activeLayer !== routedLayer.current) { cancel(); state.toast('info', 'The active layer changed outside this route. The unfinished native route was cancelled.'); return; }
    if (!state.project || latest.current && (state.project.id !== latest.current.source.projectId || state.revision !== latest.current.source.revision || sourceLookup.current !== lookup)) { cancel(); state.toast('info', 'The board changed. The unfinished native route was cancelled.'); }
  }, [project, revision, lookup, saving, reply?.source.revision, view.activeLayer, view.routeOperation]);

  const live = useMemo(() => {
    if (!project || !reply) return null;
    const local = projectForBoard(project, boardId);
    return { ...local, pcb: { ...local.pcb, traces: reply.candidate.traces, vias: reply.candidate.vias } };
  }, [project, boardId, reply]);
  const preview = useMemo(() => draft ? { ...draft, stretches: reply?.candidate.heads?.map((head) => ({ layer: head.layer, points: head.points })) ?? [] } : null, [draft, reply]);
  const anchorAt = (at: Vec2): string | undefined => {
    const current = context.current;
    if (!project || !current || current.mode.startsWith('tune-')) return;
    const local = projectForBoard(project, boardId);
    const pad = pcbPads(local, lookup).find((pad) => pad.netId && (current.netIds ?? [current.netId]).includes(pad.netId) && Math.hypot(pad.x - at[0], pad.y - at[1]) < .000002);
    if (pad) return 'pad:' + pad.key;
    return undefined;
  };
  useEffect(() => {
    if (!cursor || !draft || saving || busy.current || !latest.current) return;
    const board = project && projectForBoard(project, boardId).pcb;
    if (!board || cursor[0] < 0 || cursor[1] < 0 || cursor[0] > board.width || cursor[1] > board.height) return;
    if (rejectedAt.current?.[0] === cursor[0] && rejectedAt.current[1] === cursor[1]) return;
    rejectedAt.current = null;
    route.current?.move({ at: cursor, anchorId: anchorAt(cursor) });
  }, [cursor, !!draft, saving]);

  const control = async (operation: NativeRouteOperation, params: unknown = {}) => {
    const active = route.current;
    if (!active || busy.current) return;
    busy.current = true; setSaving(true);
    try { const value = await active.control(operation, params); if (route.current === active) { rejectedAt.current = null; return value; } }
    catch (cause) { fail(cause); }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  const finish = async (at?: Vec2, anchorId?: string) => {
    const active = route.current;
    if (!active || busy.current) return;
    const invalidSettings = problems.find((problem) => problem.kind === 'trace_width' || problem.kind === 'pns_tuning_settings');
    if (invalidSettings) return useApp.getState().toast('error', invalidSettings.message);
    busy.current = true; setSaving(true);
    try {
      // A field blur and Finish can share a frame; native settings must match the latest visible intent.
      const state = useApp.getState(), current = context.current;
      if (current && state.project) {
        if (current.mode !== state.pcbView.routeOperation) { cancel(); return; }
        const intent = nativeRouteIntent(projectForBoard(state.project, boardId), lookup, state.pcbView, current.netId, current.anchorId);
        const changed = intent.tuning ? JSON.stringify(intent.tuning) !== JSON.stringify(current.tuning) : current.mode === 'single' && intent.width !== current.width;
        if (changed) {
          await active.control('configure', intent.tuning ? { tuning: intent.tuning } : { width: intent.width });
          const next = { ...current, tuning: intent.tuning, width: intent.width }; context.current = next; setDraft(next);
        }
      }
      const value = await active.finish(at ? { at, anchorId: context.current?.mode.startsWith('tune-') ? undefined : anchorId ?? anchorAt(at) } : undefined);
      if (!mounted.current || route.current !== active) return;
      if (value.ok) cancel();
      else { rejectedAt.current = at ?? cursor; accept(value); if (value.stale) cancel(); else useApp.getState().toast('error', 'Route not stored. Resolve the rule or connection findings.'); }
    } catch (cause) { fail(cause); }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  const begin = async (netId: string, at: Vec2, anchorId: string) => {
    if (!project || busy.current || context.current) return;
    const local = projectForBoard(project, boardId), net = local.nets.find((net) => net.id === netId);
    if (!net) return;
    let intent: ReturnType<typeof nativeRouteIntent>;
    try { intent = nativeRouteIntent(local, lookup, view, netId, anchorId); }
    catch (cause) { return useApp.getState().toast('info', cause instanceof Error ? cause.message : String(cause)); }
    if (intent.tuningMode || intent.pairId) changeView({ ...(intent.tuningMode ? { focusedNetId: netId } : {}), ...(intent.pairId ? { routePairId: intent.pairId } : {}) });
    const value: NativeDraft = { mode: intent.mode, anchorId, tuning: intent.tuning, netIds: intent.netIds, netId, net: intent.name, width: intent.width, source: { projectId: project.id, boardId }, expectedSource: 'native:' + revision, stretches: [{ layer: view.activeLayer, points: [at] }] };
    sourceLookup.current = lookup; routedLayer.current = view.activeLayer; context.current = value; setDraft(value); setProblems([]); setError(false);
    const active = new NativeRouteClient((method, params) => client.call(method, params), (result) => { if (mounted.current && route.current === active) accept(result); }, (cause) => { if (route.current === active) { cancel(); fail(cause); } });
    route.current = active; busy.current = true; setSaving(true);
    try { await active.begin({ projectId: project.id, boardId, netId, at, anchorId, layer: view.activeLayer, width: intent.width, mode: intent.mode, pairId: intent.pairId, tuning: intent.tuning, behavior: view.routeBehavior, angle: intent.mode === 'single' ? view.routeMode : '45', alternate: view.routeAlternate }); }
    catch (cause) { if (route.current === active) { cancel(); fail(cause); } }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  useEffect(() => {
    const current = context.current;
    if (!current || current.mode !== 'single' || !project || !latest.current || busy.current) return;
    const rules = pcbNetRules(projectForBoard(project, boardId), lookup, current.netId), width = view.routeWidth ?? rules.trackWidth;
    if (width < rules.minWidth || width > rules.maxWidth) { setProblems([{ kind: 'trace_width', message: current.net + ' needs ' + rules.minWidth + '–' + rules.maxWidth + ' mm width.' }]); return; }
    if (width === current.width) { setProblems((items) => items.filter((item) => item.kind !== 'trace_width')); return; }
    void control('configure', { width }).then((result) => { if (result && context.current === current) { const next = { ...current, width }; context.current = next; setDraft(next); } });
  }, [view.routeWidth, saving]);

  useEffect(() => {
    const current = context.current;
    if (!current?.mode.startsWith('tune-') || !project || !latest.current || busy.current) return;
    let tuning: NativeRouteTuning | undefined;
    try { tuning = nativeRouteIntent(projectForBoard(project, boardId), lookup, view, current.netId, current.anchorId).tuning; }
    catch (cause) { setProblems([{ kind: 'pns_tuning_settings', message: cause instanceof Error ? cause.message : String(cause) }]); return; }
    if (JSON.stringify(tuning) === JSON.stringify(current.tuning)) { setProblems((items) => items.filter((item) => item.kind !== 'pns_tuning_settings')); return; }
    void control('configure', { tuning }).then((result) => { if (result && context.current === current) { const next = { ...current, tuning }; context.current = next; setDraft(next); } });
  }, [view.routeTarget, view.routeTolerance, view.routeSpacing, view.routeMinAmplitude, view.routeMaxAmplitude, saving]);

  const setLayer = async (layer: PcbCopperLayer, at?: Vec2) => {
    if (busy.current || layer === useApp.getState().pcbView.activeLayer) return;
    if (context.current?.mode.startsWith('tune-')) return useApp.getState().toast('info', 'Finish tuning before changing copper layers.');
    if (context.current) {
      if (at) { const moved = await control('move', { at, anchorId: anchorAt(at) }); if (!moved || moved.candidate.status === 'blocked' && !nativeEmptyHeadAt(moved.candidate, at)) return; }
      const result = await control('via', { layer });
      if (!result || result.candidate.status === 'blocked') return;
      setSteps((steps) => steps + 1);
    }
    const current = useApp.getState().pcbView;
    routedLayer.current = layer; changeView({ activeLayer: layer, hiddenLayers: current.hiddenLayers.filter((item) => item !== layer) });
  };
  const changedCopper = useMemo(() => project && reply ? nativeChangedCopper(projectForBoard(project, boardId), reply.candidate) : NOTHING_CHANGED as Set<string>, [project, reply, boardId]);
  return {
    draft, preview, live, changedCopper, layer: view.activeLayer, saving, problems, status: saving ? 'checking' as const : error ? 'error' as const : problems.length || reply?.candidate.status === 'blocked' ? 'blocked' as const : draft ? 'clear' as const : 'idle' as const,
    measurements: reply?.candidate.measurements, cancel, finish, setLayer, canBack: steps > 0,
    pad(pad: PcbPad) {
      if (!pad.netId) return useApp.getState().toast('info', 'Connect this pin in Schematic before routing it.');
      if (context.current && !(context.current.netIds ?? [context.current.netId]).includes(pad.netId)) return useApp.getState().toast('error', 'Finish on ' + context.current.net + '.');
      if (context.current) void finish([pad.x, pad.y], 'pad:' + pad.key); else void begin(pad.netId, [pad.x, pad.y], 'pad:' + pad.key);
    },
    copper(id: string, at: Vec2) {
      if (!project) return;
      const local = live ?? projectForBoard(project, boardId), trace = local.pcb.traces.find((item) => item.id === id);
      if (trace && trace.layer !== useApp.getState().pcbView.activeLayer) return useApp.getState().toast('info', 'Activate ' + trace.layer + ' before routing from this track.');
      const anchor = nativeCopperAnchor(local, id, at, !!reply);
      if (!anchor) return;
      if (context.current && !(context.current.netIds ?? [context.current.netId]).includes(anchor.netId)) return useApp.getState().toast('error', 'Finish on ' + context.current.net + '.');
      if (context.current) void finish(anchor.at, anchor.id); else void begin(anchor.netId, anchor.at, anchor.id);
    },
    corner(at: Vec2) { if (context.current?.mode.startsWith('tune-')) { void finish(at); return; } void control('fix', { at, anchorId: anchorAt(at), finish: false }).then((value) => { if (value && value.candidate.status !== 'blocked') setSteps((steps) => steps + 1); }); },
    via(at?: Vec2) { if (context.current) void setLayer(useApp.getState().pcbView.routeViaLayer, at); },
    back() { const previous = routedLayer.current; void control('back').then((value) => { if (value) { setSteps((steps) => Math.max(0, steps - 1)); const layer = value.candidate.activeLayer ?? value.candidate.heads?.at(-1)?.layer; if (layer) { routedLayer.current = layer; changeView({ activeLayer: layer, ...(layer !== previous ? { routeViaLayer: previous } : {}) }); } } }); },
    flip() { void control('flip').then((value) => { if (value) changeView({ routeAlternate: !useApp.getState().pcbView.routeAlternate }); }); },
  };
}
