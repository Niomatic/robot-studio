import { CircleAlert, CircleCheck, Download, Loader, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { RouteSummary } from '@core/boardCircuit';
import { request, useApp } from '@/state/store';

interface BoardActionsProps {
  /** Parts on the board, connections still open, places that break the fabrication rules. */
  placed: number;
  open: number;
  problems: number;
  routed: boolean;
}

/** In words: what state the board is in. */
function verdict({ placed, open, problems, routed }: BoardActionsProps): { text: string; good: boolean } {
  if (!placed) return { text: 'Nothing on the board yet', good: false };
  if (problems) return { text: `${problems} place${problems > 1 ? 's' : ''} break the fabrication rules`, good: false };
  if (open) return { text: routed ? `${open} connection${open > 1 ? 's' : ''} still open` : `${open} connection${open > 1 ? 's' : ''} to route`, good: false };
  return { text: 'Routed · ready to order', good: true };
}

/**
 * What the board needs next, as two buttons: route it, then get the files a board house
 * builds from. The state of the board is said in words beside them.
 */
export function BoardActions(props: BoardActionsProps) {
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState<'route' | 'export' | null>(null);
  const { text, good } = verdict(props);

  const route = async () => {
    setBusy('route');
    const done = await request<RouteSummary>('board.route');
    setBusy(null);
    if (!done) return;
    if (done.ok) toast('info', `Board routed: ${done.traces} traces and ${done.vias} vias in ${(done.ms / 1000).toFixed(1)} s. It keeps the fabrication rules.`);
    else toast('error', `The router left ${done.unrouted.length} connection(s) open and ${done.problems.length} rule problem(s). Move the parts apart and route again.`);
  };

  const order = async () => {
    setBusy('export');
    const done = await request<{ folder: string; files: string[]; warnings: string[] }>('board.export');
    setBusy(null);
    if (!done) return;
    toast(done.warnings.length ? 'error' : 'info', done.warnings.length ? `Files written, but: ${done.warnings.join(' ')}` : `${done.files.length} fabrication files written (Gerber, drill, parts list). Upload the .zip to a board house.`);
    void request('exports.reveal', { path: done.folder });
  };

  return (
    <div className="view-toolbar board-actions">
      <span className={`verdict ${good ? 'good' : ''}`}>
        {good ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
        {text}
      </span>
      <button className="btn sm primary" disabled={!props.placed || busy !== null} title="Draw all the copper automatically, on both layers. Replaces the copper that is there (one undo brings it back)." onClick={() => void route()}>
        {busy === 'route' ? <Loader size={13} className="spin" /> : <Sparkles size={13} />}
        {busy === 'route' ? 'Routing…' : props.routed ? 'Route again' : 'Route board'}
      </button>
      <button className="btn sm" disabled={!props.routed || busy !== null} title="Write the files a board house needs: Gerber layers, drill file, parts list — and open the folder" onClick={() => void order()}>
        {busy === 'export' ? <Loader size={13} className="spin" /> : <Download size={13} />}
        Order files
      </button>
    </div>
  );
}
