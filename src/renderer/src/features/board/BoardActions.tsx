import { CircleCheck, Download, Loader, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RouteSummary } from '@core/boardCircuit';
import { boardEditConflict } from './boardEditSource';
import { request, useApp } from '@/state/store';

interface Props { projectId: string; boardId: string; placed: number; routed: boolean; disabled: boolean; manufacture(tab: 'drc' | 'fabrication'): void; check(): void }
export function BoardActions({ projectId, boardId, placed, routed, disabled, manufacture, check }: Props) {
  const [busy, setBusy] = useState(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const route = async () => {
    if (disabled || busy || boardEditConflict(useApp.getState().project, { projectId, boardId })) return;
    setBusy(true);
    const result = await request<RouteSummary>('board.route', { boardId, projectId });
    if (!alive.current) return;
    setBusy(false);
    if (!result || boardEditConflict(useApp.getState().project, { projectId, boardId })) return;
    const toast = useApp.getState().toast;
    if (result.stale || result.source?.projectId !== projectId || result.source.boardId !== boardId) toast('info', 'The design changed during routing. Review the current copper and run the check again.');
    else toast(result.ok ? 'info' : 'error', result.ok ? 'Routed ' + result.traces + ' tracks and ' + result.vias + ' vias. Run native DRC before fabrication.' : 'Routing left ' + result.unrouted.length + ' open connections and ' + result.problems.length + ' local rule findings.');
  };
  return <><button className="btn sm" disabled={disabled || busy || !placed} title="Autoroute this board. Existing copper is replaced in one undoable change." onClick={() => void route()}>{busy ? <Loader size={13} className="spin" /> : <Sparkles size={13} />}{busy ? 'Routing…' : routed ? 'Route again' : 'Autoroute'}</button><button className="btn sm" disabled={disabled || busy} title="The design-rule check: run KiCad's check and see its violations on the board" onClick={check}><CircleCheck size={13} />Check</button><button className="btn sm primary" disabled={disabled || busy} onClick={() => manufacture('fabrication')}><Download size={13} />Manufacture</button></>;
}
