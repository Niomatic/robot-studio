import { Check, CircuitBoard, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { staleBoards } from '@core/boardModule';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleDef } from '@core/types';
import { syncBoards, useApp, useLookup } from '@/state/store';

/**
 * A circuit board in the robot, in its details (brief 181): which board it is, what its PCB gives it, whether it
 * is as its PCB is now — and the way to where it is edited. Nothing of it is changed here: it is made from its PCB.
 */
export function BoardCard({ def }: { def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const openPcb = useApp((s) => s.openPcb);
  const lookup = useLookup();
  const [busy, setBusy] = useState(false);
  const id = def.board!.id;
  const known = project.boards?.some((board) => board.id === id) || id === boardById(project).id;
  const stale = useMemo(() => known && staleBoards(project, lookup).includes(id), [project, lookup, id, known]);
  if (!known) return null;
  const board = boardById(project, id), pcb = boardLayout(project, id), config = pcbConfiguration(pcb);
  const placed = Object.keys(pcb.placements).length;
  const update = () => {
    setBusy(true);
    void syncBoards().finally(() => setBusy(false));
  };
  return (
    <div className="dt-board">
      <div className="head">
        <span className="ico">
          <CircuitBoard size={18} />
        </span>
        <span className="grow">
          <b>
            Circuit board · {board.name}
          </b>
          <i>
            {id} · {pcb.width} × {pcb.height} × {config.stackup.thickness} mm · {config.stackup.copperLayers} {config.stackup.copperLayers === 1 ? 'layer' : 'layers'}
          </i>
        </span>
      </div>
      <p className="dt-note">
        Made from its PCB: its outline, thickness, drills and where its {placed} {placed === 1 ? 'component sits' : 'components sit'}. It is not edited here — change it in the PCB place and it follows.
      </p>
      <div className={`state ${stale ? 'stale' : 'ok'}`}>
        {stale ? <RefreshCw size={13} className={busy ? 'spin' : ''} /> : <Check size={13} />}
        <span>{stale ? 'Its PCB changed. The board here follows once the PCB place is left.' : 'As its PCB is now.'}</span>
        {stale && (
          <button className="btn ghost sm" disabled={busy} onClick={update} title="Build it again from its PCB now">
            Update now
          </button>
        )}
      </div>
      <button className="btn primary sm" onClick={() => openPcb(id)} title={`Open ${board.name} in the PCB place`}>
        <CircuitBoard size={13} /> Edit in PCB
      </button>
    </div>
  );
}
