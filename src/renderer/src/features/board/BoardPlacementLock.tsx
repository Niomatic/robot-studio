import { Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import { boardLayout } from '@core/boards';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';

/** The padlock reflects actual saved component locks on this board. */
export function BoardPlacementLock({ project, boardId, disabled }: { project: Project; boardId: string; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const placements = boardLayout(project, boardId).placements, values = Object.values(placements);
  const locked = values.length > 0 && values.every((placement) => placement.locked);
  const label = locked ? 'Unlock all component positions' : 'Lock all component positions';
  const Icon = locked ? Lock : Unlock;
  const toggle = async () => {
    if (disabled || busy || !values.length) return;
    setBusy(true);
    try {
      await dispatch({ type: 'pcb.placements.lock', projectId: project.id, boardId, locked: !locked, expected: placements });
    } finally { setBusy(false); }
  };
  return <button className={'icon-btn' + (locked ? ' on' : '')} type="button" title={label} aria-label={label} aria-pressed={locked} disabled={disabled || busy || !values.length} onClick={() => void toggle()}><Icon size={15} /></button>;
}
