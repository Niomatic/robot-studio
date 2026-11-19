import { useState } from 'react';
import { boardById, boardLayout, projectBoards } from '@core/boards';
import { pcbUnits } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';
import type { Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { PcbModal } from './PcbModal';
import { newBoardSettings } from '@/state/settings';

interface Props { project: Project; boardId?: string; close(): void }
export function BoardNameDialog({ project, boardId, close }: Props) {
  const [source] = useState(project.id), [initial] = useState(boardId ? boardById(project, boardId).name : '');
  const units = boardId ? pcbUnits(boardLayout(project, boardId)) : 'mm';
  const [name, setName] = useState(initial), [width, setWidth] = useState(100), [height, setHeight] = useState(80), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const save = async () => {
    if (busy || !name.trim()) return;
    const current = useApp.getState().project;
    if (!current || current.id !== source) { setError('The project changed. Reopen this dialog.'); return; }
    if (boardId && projectBoards(current).find((board) => board.id === boardId)?.name !== initial) { setError('This board was renamed or removed elsewhere. Reopen this dialog.'); return; }
    setBusy(true);
    const result = boardId ? await dispatch({ type: 'board.update', id: boardId, patch: { name: name.trim() } }) : await dispatch<{ id: string }>({ type: 'board.create', name: name.trim(), width, height, ...newBoardSettings() });
    setBusy(false);
    if (result && useApp.getState().project?.id === source) { if (!boardId && typeof result.id === 'string') useApp.getState().setBoardId(result.id); close(); }
  };
  return <PcbModal narrow title={boardId ? 'Rename board' : 'Create control board'} description={boardId ?? 'An independent PCB with its own schematic pages.'} close={close}><form onSubmit={(event) => { event.preventDefault(); void save(); }}><div className="pcb-dialog-body"><label className="pcb-field"><span>Board name</span><input data-autofocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>{!boardId && <div className="pcb-fields"><label className="pcb-field"><span>Width · {units}</span><BoardLengthInput units={units} min={5} max={1000} value={width} change={setWidth} /></label><label className="pcb-field"><span>Height · {units}</span><BoardLengthInput units={units} min={5} max={1000} value={height} change={setHeight} /></label></div>}{error && <p className="pcb-form-error" role="alert">{error}</p>}</div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !name.trim() || !boardId && (!Number.isFinite(width) || !Number.isFinite(height) || width < 5 || height < 5 || width > 1000 || height > 1000)}>{busy ? 'Saving…' : boardId ? 'Rename board' : 'Create board'}</button></footer></form></PcbModal>;
}
