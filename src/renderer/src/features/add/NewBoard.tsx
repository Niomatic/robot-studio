import { Check, CircuitBoard, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { robotBoards } from '@core/boardModule';
import { boardLayout } from '@core/boards';
import { client } from '@/state/api';
import { useApp, useLookup } from '@/state/store';
import { assemblyLabel } from '@/ui/assemblyLabel';

/**
 * A circuit board of the project put into the robot (brief 181). The board is not designed here: it is the one
 * its PCB makes — outline, thickness, drills, a mounting point at each hole, every placed component on it — and
 * it follows its PCB afterwards. So this lists the project's boards and adds one as it is.
 */
export function NewBoard({ onDone }: { onDone: () => void }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const openPcb = useApp((s) => s.openPcb);
  const toast = useApp((s) => s.toast);
  const lookup = useLookup();
  const [inside, setInside] = useState(() => useApp.getState().selectedAssembly ?? useApp.getState().focusAssembly ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const boards = useMemo(() => robotBoards(project, lookup), [project, lookup]);

  const add = async (boardId: string) => {
    setBusy(boardId);
    try {
      const placed = await client.call<{ partId: string }>('board.robot.place', { boardId, ...(inside ? { assemblyId: inside } : {}) });
      select([placed.partId]);
      onDone();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const show = (partId: string) => {
    select([partId]);
    onDone();
  };

  return (
    <div className="add-form">
      <p className="add-lead">
        A circuit board comes into the robot as it is designed in the PCB place: its outline, thickness and drills, a mounting point at each of its mounting holes, and every component placed on it sitting where the PCB has it. Nothing of it is edited
        here — change the PCB and the board in the robot follows.
      </p>
      <div className="field">
        <label>Inside</label>
        <select className="input" value={inside} onChange={(e) => setInside(e.target.value)}>
          <option value="">Robot (top level)</option>
          {project.assemblies.map((a) => (
            <option key={a.id} value={a.id}>
              {assemblyLabel(project, a.id)}
            </option>
          ))}
        </select>
      </div>
      <div className="add-boards">
        {boards.map((board) => {
          const pcb = boardLayout(project, board.boardId);
          return (
            <div key={board.boardId} className="add-board">
              <CircuitBoard size={20} />
              <span className="grow">
                <b>{board.name}</b>
                <small>
                  {board.boardId} · {pcb.width} × {pcb.height} mm · {board.components} {board.components === 1 ? 'component' : 'components'} placed
                </small>
              </span>
              <button className="btn ghost sm" title="Open this board in the PCB place" onClick={() => { openPcb(board.boardId); onDone(); }}>
                PCB
              </button>
              {board.partId ? (
                <button className="btn sm" title={`It is in the robot as ${board.partId}: show it`} onClick={() => show(board.partId!)}>
                  <Check size={13} /> In the robot
                </button>
              ) : (
                <button className="btn primary sm" disabled={busy !== null} onClick={() => void add(board.boardId)}>
                  <Plus size={13} /> {busy === board.boardId ? 'Building…' : 'Add to the robot'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="add-note">A new board is made in the Schematic or the PCB place; it then appears here.</p>
    </div>
  );
}
