import { useState } from 'react';
import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole } from '@core/electricalRole';
import { boardSheets } from '@core/schematicSheets';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/** Legacy loose components are assigned explicitly, never migrated to an arbitrary board. */
export function SchematicOrganizeDialog({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const navigate = useApp((s) => s.setSchematicView);
  const boards = projectBoards(project);
  const parts = project.parts.filter((part) => electricalRole(lookup(part.moduleId)) === 'component' && boardOfPart(project, part.id) === null);
  const [selected, setSelected] = useState(parts.map((part) => part.id));
  const [target, setTarget] = useState(boards[0].id);
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const boardId = boards.some((board) => board.id === target) ? target : boards[0].id;
  const sheets = boardSheets(project, boardId);
  const sheetId = sheets.find((item) => item.id === sheet)?.id ?? sheets[0].id;
  const ids = selected.filter((id) => parts.some((part) => part.id === id));
  const assign = async () => {
    if (!ids.length || busy) return;
    setBusy(true);
    const result = await dispatch({ type: 'board.assign', partIds: ids, boardId, schematicSheetId: sheetId });
    setBusy(false);
    if (result) { navigate({ section: 'boards', boardId, sheetId, assemblyId: null }); close(); }
  };
  return <SchematicModal title="Organize board components" description="Choose the board and sheet for components that have not been assigned yet." close={close}><form onSubmit={(event) => { event.preventDefault(); void assign(); }}><div className="schematic-dialog-body">{parts.map((part) => <label key={part.id}><input type="checkbox" checked={ids.includes(part.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, part.id] : selected.filter((id) => id !== part.id))} /> {part.id} · {part.name}</label>)}{!parts.length && <p className="dialog-note">Every board component has a board assignment.</p>}<label htmlFor="schematic-organize-board">Control board</label><select id="schematic-organize-board" value={boardId} onChange={(event) => { setTarget(event.target.value); setSheet(''); }}>{boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}</select><label htmlFor="schematic-organize-sheet">Schematic sheet</label><select id="schematic-organize-sheet" value={sheetId} onChange={(event) => setSheet(event.target.value)}>{sheets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!ids.length || busy}>{busy ? 'Assigning…' : `Assign ${ids.length} components`}</button></footer></form></SchematicModal>;
}
