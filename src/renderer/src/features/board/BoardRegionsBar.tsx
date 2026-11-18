import { AlertTriangle, Check, Layers2, RefreshCw, X } from 'lucide-react';
import type { BackgroundJob } from '@core/jobs';
import { client } from '@/state/api';
import { dispatch, useApp } from '@/state/store';
import './pcbRegions.css';

interface Props {
  projectId: string; boardId: string;
  status: 'unfilled' | 'stale' | 'current';
  /** The board rebuilds its regions after every change (brief 158); by default only when asked. */
  auto: boolean;
  /** This window asked for a rebuild that has not answered yet. */
  filling: boolean;
  disabled: boolean;
  rebuild(): void;
}

/**
 * The regions' state at the top of the board (brief 158). As in Altium, a region is not filled again by itself while
 * copper is edited: when the board changed, the bar says the regions are out of date and offers "Rebuild regions" —
 * heavy work, so the person starts it and sees it run. "Auto rebuild" is the other way, and is chosen here.
 */
export function BoardRegionsBar({ projectId, boardId, status, auto, filling, disabled, rebuild }: Props) {
  const job = useApp((state) => state.jobs.find((item) => item.key === `pcb.fill:${boardId}`));
  const running = filling || !!job;
  const toggle = () => void dispatch({ type: 'pcb.regions.rebuild', projectId, boardId, mode: auto ? 'manual' : 'auto' });
  const told = running ? 'KiCad fills every region of this board again.' : status === 'current' ? 'The regions are filled as the board is now.' : status === 'stale' ? 'The board changed since the regions were filled: their last fill is shown, hatched. Rebuild them for the copper as it is now.' : 'The regions have no fill yet: only their outlines are shown.';
  return <div className={'pcb-regions-bar ' + (running ? 'running' : status)} role="status" aria-label="Copper regions" title={told}>
    <span className="pcb-regions-state">
      {running ? <RefreshCw size={13} className="spin" /> : status === 'current' ? <Check size={13} /> : status === 'stale' ? <AlertTriangle size={13} /> : <Layers2 size={13} />}
      <span>{running ? <><b>Rebuilding regions</b>{job?.detail ? ` · ${job.detail}` : ''}</> : status === 'current' ? 'Regions up to date' : status === 'stale' ? <b>Regions out of date</b> : <b>Regions not built yet</b>}</span>
    </span>
    {running && <Progress job={job} />}
    {!running && status !== 'current' && <button className="btn sm primary" disabled={disabled} title="KiCad fills every region of this board again (B)" onClick={rebuild}><RefreshCw size={12} />{status === 'stale' ? 'Rebuild regions' : 'Build regions'}<kbd>B</kbd></button>}
    {running && job?.cancellable && <button className="icon-btn" title="Stop rebuilding" aria-label="Stop rebuilding the regions" onClick={() => void client.call('jobs.cancel', { id: job.id }).catch(() => undefined)}><X size={12} /></button>}
    <i className="pcb-regions-gap" />
    <button role="switch" aria-checked={auto} className="pcb-regions-auto" disabled={disabled} title={auto ? 'Regions are rebuilt after every change: each edit of copper waits for KiCad. Click to rebuild them only when you ask.' : 'Regions are rebuilt only when you ask. Click to rebuild them after every change (each edit of copper then waits for KiCad).'} onClick={toggle}>
      <span className={'pcb-switch ' + (auto ? 'on' : '')}><span /></span>Auto rebuild
    </button>
  </div>;
}

function Progress({ job }: { job?: BackgroundJob }) {
  const share = job?.progress;
  return <span className={'pcb-regions-progress ' + (share === null || share === undefined ? 'unknown' : '')}><span style={share !== null && share !== undefined ? { width: `${Math.round(share * 100)}%` } : undefined} /></span>;
}
