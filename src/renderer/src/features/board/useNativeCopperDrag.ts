import { useEffect, useMemo, useRef, useState } from 'react';
import { projectForBoard } from '@core/boards';
import type { NativeRouteReply } from '@core/pcbNativeRouting';
import type { Vec2 } from '@core/types';
import { client } from '@/state/api';
import { useApp, useLookup } from '@/state/store';
import { NativeRouteClient } from './NativeRouteClient';
import { nativeChangedCopper, nativeCopperAnchor } from './nativeRoutingAnchor';

export type CopperGesture = 'drag' | 'slide';

/** Drag previews are native copper snapshots; only the shared final gate writes a project. */
export function useNativeCopperDrag(boardId: string, cursor: Vec2 | null, gesture: CopperGesture | null) {
  const project = useApp((state) => state.project), revision = useApp((state) => state.revision), view = useApp((state) => state.pcbView);
  const lookup = useLookup();
  const connected = useApp((state) => state.connected);
  const [via, setVia] = useState(false);
  const [reply, setReply] = useState<NativeRouteReply | null>(null), [active, setActive] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState(false);
  const heldCursor = useRef<Vec2 | null>(null);
  const route = useRef<NativeRouteClient | null>(null), busy = useRef(false), mounted = useRef(true), source = useRef({ lookup, layer: view.activeLayer, gesture });
  const cancel = () => { route.current?.close(); route.current = null; heldCursor.current = null; if (mounted.current) { setActive(false); setReply(null); setError(false); } };
  const fail = (cause: unknown) => { if (mounted.current) { setError(true); useApp.getState().toast('error', cause instanceof Error ? cause.message : String(cause)); } };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; route.current?.close(); }; }, []);
  useEffect(() => {
    if (!route.current || busy.current) return;
    if (!connected || source.current.gesture !== gesture || source.current.layer !== view.activeLayer || source.current.lookup !== lookup || reply && (reply.source.projectId !== project?.id || reply.source.revision !== revision)) cancel();
  }, [connected, gesture, view.activeLayer, lookup, project, revision, saving]);
  useEffect(() => {
    if (!cursor || !active || saving || busy.current || !project) return;
    // Starting and rejected edits wait for actual pointer motion, including off-grid source copper.
    if (heldCursor.current?.[0] === cursor[0] && heldCursor.current[1] === cursor[1]) return;
    heldCursor.current = null;
    const { pcb } = projectForBoard(project, boardId);
    if (cursor[0] >= 0 && cursor[1] >= 0 && cursor[0] <= pcb.width && cursor[1] <= pcb.height) route.current?.move({ at: cursor });
  }, [cursor, active, saving]);
  const live = useMemo(() => {
    if (!project || !reply) return null;
    const local = projectForBoard(project, boardId);
    return { ...local, pcb: { ...local.pcb, traces: reply.candidate.traces, vias: reply.candidate.vias } };
  }, [project, boardId, reply]);
  const begin = async (id: string, at: Vec2) => {
    if (!project || !gesture || route.current || busy.current) return;
    const local = projectForBoard(project, boardId), anchor = nativeCopperAnchor(local, id, at, false);
    if (!anchor) return;
    const via = local.pcb.vias.some((item) => item.id === id), trace = local.pcb.traces.find((item) => item.id === id);
    if (via && gesture === 'slide') return useApp.getState().toast('info', 'Use Drag for a via. Slide moves a track segment.');
    if (trace && trace.layer !== view.activeLayer) return useApp.getState().toast('info', 'Activate this track’s copper layer first.');
    source.current = { lookup, layer: view.activeLayer, gesture }; heldCursor.current = cursor; setVia(via); setActive(true); setReply(null); setError(false); busy.current = true; setSaving(true);
    const instance = new NativeRouteClient((method, params) => client.call(method, params), (value) => { if (mounted.current && route.current === instance) { setReply(value); setError(false); } }, (cause) => { if (route.current === instance) { cancel(); fail(cause); } });
    route.current = instance;
    try { await instance.beginDrag({ projectId: project.id, boardId, anchorId: anchor.id, at: anchor.at, layer: view.activeLayer, kind: gesture, behavior: !via && gesture === 'drag' ? 'highlight' : view.routeBehavior }); }
    catch (cause) { if (route.current === instance) { cancel(); fail(cause); } }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  const finish = async (at?: Vec2) => {
    const instance = route.current;
    if (!instance || busy.current) return;
    busy.current = true; setSaving(true);
    try {
      const value = await instance.finish(at ? { at } : undefined);
      if (mounted.current && route.current === instance) { if (value.ok) cancel(); else if (value.stale) { cancel(); useApp.getState().toast('info', 'The board changed. Start the copper edit again.'); } else { heldCursor.current = cursor ?? at ?? null; setReply(value); useApp.getState().toast('error', 'Copper edit not stored. Resolve the rule or connection findings.'); } }
    } catch (cause) { heldCursor.current = cursor ?? at ?? null; fail(cause); }
    finally { busy.current = false; if (mounted.current) setSaving(false); }
  };
  return { active, via, live, saving, cancel, begin, finish, problems: reply?.problems ?? [], changedCopper: project && reply ? nativeChangedCopper(projectForBoard(project, boardId), reply.candidate) : new Set<string>(), status: saving ? 'checking' as const : error ? 'error' as const : reply?.candidate.status === 'blocked' || reply?.problems?.length ? 'blocked' as const : active && reply ? 'clear' as const : 'idle' as const };
}
