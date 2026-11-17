import { Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import { boardLayout } from '@core/boards';
import { pcbUnits } from '@core/pcbUnits';
import type { PcbPlacement, Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { placementEditConflict } from '../boardEditSource';
import { BoardLengthInput } from '../dialogs/BoardLengthInput';

/** Where a component sits, typed in: X, Y, its turn and its side, and its position lock — all guarded against a stale read. */
export function PlacementFields({ project, boardId, partId, initial }: { project: Project; boardId: string; partId: string; initial: PcbPlacement }) {
  const [draft, setDraft] = useState({ ...initial }), [busy, setBusy] = useState(false);
  const units = pcbUnits(boardLayout(project, boardId));
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  const save = async () => {
    if (initial.locked || busy || !changed) return;
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, partId, initial);
    if (problem) return useApp.getState().toast('info', problem);
    setBusy(true);
    await dispatch({ type: 'pcb.place', projectId: project.id, boardId, partId, ...draft, expected: initial });
    setBusy(false);
  };
  const setLock = async () => {
    if (busy) return;
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, partId, initial);
    if (problem) return useApp.getState().toast('info', problem);
    setBusy(true);
    await dispatch({ type: 'pcb.placement.lock', projectId: project.id, boardId, partId, locked: !initial.locked, expected: initial });
    setBusy(false);
  };
  const LockIcon = initial.locked ? Lock : Unlock;
  return <form className="pcb-placement-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <button type="button" className="btn sm" aria-pressed={!!initial.locked} disabled={busy} onClick={() => void setLock()}><LockIcon size={12} />{initial.locked ? 'Unlock position' : 'Lock position'}</button>
    <div className="pcb-fields">{(['x', 'y', 'rotation'] as const).map((key) => <label className="pcb-field" key={key}><span>{key === 'rotation' ? 'Rotation · °' : key.toUpperCase() + ' · ' + units}</span>{key === 'rotation' ? <input type="number" step={90} disabled={busy || !!initial.locked} value={Number.isFinite(draft[key]) ? draft[key] : ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.valueAsNumber })} /> : <BoardLengthInput required units={units} step={.5} disabled={busy || !!initial.locked} value={draft[key]} change={(value) => setDraft((current) => ({ ...current, [key]: value }))} />}</label>)}
      <label className="pcb-field"><span>Mount side</span><select disabled={busy || !!initial.locked} value={draft.side} onChange={(event) => setDraft({ ...draft, side: event.target.value as 'top' | 'bottom' })}><option value="top">Top</option><option value="bottom">Bottom</option></select></label></div>
    <button className="btn sm primary" disabled={!!initial.locked || !changed || busy || ![draft.x, draft.y, draft.rotation].every(Number.isFinite)}>{busy ? 'Applying…' : 'Apply placement'}</button>
  </form>;
}
