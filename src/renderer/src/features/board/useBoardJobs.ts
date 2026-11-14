import { useEffect, useState, useSyncExternalStore } from 'react';
import { boardById } from '@core/boards';
import { makeLookup } from '@core/project';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { BoardJobs, boardJobStale, type BoardJobScope, type NativeBoardStatus } from './boardJobs';

function context(scope: BoardJobScope) {
  const state = useApp.getState(), project = state.project;
  let valid = false;
  try { valid = !!project && state.connected && project.id === scope.projectId && boardById(project, state.boardId ?? undefined).id === scope.boardId; } catch { /* A deleted board invalidates the dialog. */ }
  const lookup = project && makeLookup(project, (id) => state.catalog.find((def) => def.id === id));
  const identity = project && lookup ? JSON.stringify([...new Set(project.parts.map((part) => part.moduleId))].sort().map((id) => [id, lookup(id)])) : '';
  return { valid, revision: state.revision, identity };
}
const jobs = new BoardJobs((method, params) => client.call(method, params), context);

export function useBoardJobs(scope: BoardJobScope) {
  const connected = useApp((state) => state.connected);
  const project = useApp((state) => state.project), revision = useApp((state) => state.revision), catalog = useApp((state) => state.catalog), boardId = useApp((state) => state.boardId);
  useSyncExternalStore(jobs.subscribe, jobs.snapshot);
  const state = jobs.read(scope), running = jobs.running(), observed = running ?? state.job;
  const [native, setNative] = useState<NativeBoardStatus | null>(null), [statusError, setStatusError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const current = context(scope);
  useEffect(() => {
    if (!connected) return;
    let active = true;
    void client.call<NativeBoardStatus>('kicad.status').then((value) => { if (active) { setNative(value); setStatusError(''); } }).catch((error: unknown) => { if (active) setStatusError(error instanceof Error ? error.message : String(error)); });
    return () => { active = false; };
  }, [connected, scope.projectId, scope.boardId, refresh]);
  useEffect(() => {
    if (!connected || !observed) return;
    const target = observed.source;
    let active = true, timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      await jobs.poll(target);
      if (active && jobs.read(target).job?.status === 'running') timer = setTimeout(() => void poll(), 900);
    };
    void poll();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [connected, observed?.id, scope.projectId, scope.boardId, project?.id]);
  // Store subscriptions above recalculate validity and stale evidence after edits or library updates.
  void revision; void catalog; void boardId;
  return { state, native, statusError, valid: current.valid, stale: boardJobStale(state, current, scope), running, refreshStatus: () => setRefresh((value) => value + 1), start: (kind: Parameters<BoardJobs['start']>[1], format?: 'step' | 'glb') => jobs.start(scope, kind, format), cancel: () => jobs.cancel(scope), cancelRunning: () => { const job = jobs.running(); return job ? jobs.cancel(job.source) : Promise.resolve(); }, export: (kind: 'local' | 'kicad') => jobs.export(scope, kind) };
}
