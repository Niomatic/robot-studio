import { ArrowUpRight, Box, CircuitBoard, Plus } from 'lucide-react';
import { boardById, boardLayout, boardOfPart } from '@core/boards';
import { GROUP_INFO, groupOf } from '@core/groups';
import type { ModuleDef, PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { assemblyLabel } from '@/ui/assemblyLabel';

/**
 * A part's way on from its details on the schematic (brief 182). A schematic holds two kinds of part: those soldered to a board,
 * whose way is the PCB — "See it on the PCB" where its footprint is placed, the PCB place opening on that board with it selected,
 * or "Add it to the PCB" where it is not yet, placed in the middle of its board to be moved there — and those on no board, an
 * actuator, a motor, a battery, a module not mounted, whose way is the robot: "See it in the robot", the 3D design with it selected.
 * The other half of the PCB's "See it on the schematic" (brief 173).
 */
export function PcbCard({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const openPcb = useApp((s) => s.openPcb);
  const setWorkspace = useApp((s) => s.setWorkspace);
  if (!def.pins?.length) return null;
  const boardId = boardOfPart(project, part.id);
  if (!boardId) {
    const group = GROUP_INFO[groupOf(part, def)];
    return <button className="dt-go dt-pcb" onClick={() => { select([part.id]); setWorkspace('assembly'); }} title="Open the robot in 3D with it selected">
      <span className="ico"><Box size={16} /></span>
      <span className="grow"><b>See it in the robot</b><i>{group.label} · {part.assemblyId ? assemblyLabel(project, part.assemblyId) : 'the robot'} · on no board</i></span>
      <ArrowUpRight size={14} />
    </button>;
  }
  const board = boardById(project, boardId), layout = boardLayout(project, boardId);
  const placed = layout.placements[part.id];
  const show = () => { select([part.id]); openPcb(boardId); };
  const add = async () => {
    const result = await dispatch({ type: 'pcb.place', projectId: project.id, boardId, partId: part.id, x: layout.width / 2, y: layout.height / 2, rotation: 0, side: 'top', expected: null });
    if (result) show();
  };
  return placed
    ? <button className="dt-go dt-pcb" onClick={show} title="Open the PCB with it selected">
      <span className="ico"><CircuitBoard size={16} /></span>
      <span className="grow"><b>See it on the PCB</b><i>{board.name} · {placed.side === 'top' ? 'top' : 'bottom'} side · at {placed.x.toFixed(1)}, {placed.y.toFixed(1)} mm</i></span>
      <ArrowUpRight size={14} />
    </button>
    : <button className="dt-go dt-pcb" onClick={() => void add()} title="Place its footprint in the middle of the board and open the PCB with it selected">
      <span className="ico"><Plus size={16} /></span>
      <span className="grow"><b>Add it to the PCB</b><i>Not on {board.name} yet: placed in its middle, to be moved there</i></span>
      <ArrowUpRight size={14} />
    </button>;
}
