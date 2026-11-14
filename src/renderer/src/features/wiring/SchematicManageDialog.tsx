import { useEffect, useState } from 'react';
import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole } from '@core/electricalRole';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';

/** Names and page membership use shared commands; purchased module internals stay read-only. */
export function SchematicManageDialog({ target, close, manage, customize }: { target: SchematicManageTarget; close(): void; manage(target: SchematicManageTarget): void; customize(target: SchematicAppearanceTarget): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const navigate = useApp((s) => s.setSchematicView);
  const boards = projectBoards(project);
  const board = target.kind !== 'part' ? boards.find((item) => item.id === target.boardId) : undefined;
  const sheet = target.kind === 'sheet' && board ? boardSheets(project, board.id).find((item) => item.id === target.sheetId) : undefined;
  const part = target.kind === 'part' ? project.parts.find((item) => item.id === target.partId) : undefined;
  const entity = target.kind === 'board' ? board : target.kind === 'sheet' ? sheet : part;
  const role = part ? electricalRole(lookup(part.moduleId)) : null;
  const location = part ? schematicSheetOfPart(project, part.id) : null;
  const [name, setName] = useState(entity?.name ?? '');
  const [description, setDescription] = useState(entity && 'description' in entity ? entity.description ?? '' : '');
  const [destination, setDestination] = useState(location?.boardId ?? '');
  const [sheetId, setSheetId] = useState(location?.sheetId ?? '');
  const [busy, setBusy] = useState(false);
  const [nameEdited, setNameEdited] = useState(false);
  const [descriptionEdited, setDescriptionEdited] = useState(false);
  const [placementEdited, setPlacementEdited] = useState(false);
  const sourceDescription = entity && 'description' in entity ? entity.description ?? '' : '';
  useEffect(() => { if (!nameEdited) setName(entity?.name ?? ''); }, [entity?.name, nameEdited]);
  useEffect(() => { if (!descriptionEdited) setDescription(sourceDescription); }, [sourceDescription, descriptionEdited]);
  useEffect(() => {
    if (!placementEdited) { setDestination(location?.boardId ?? ''); setSheetId(location?.sheetId ?? ''); }
  }, [location?.boardId, location?.sheetId, placementEdited]);
  const destinationBoard = boards.find((item) => item.id === destination);
  const sheets = destinationBoard ? boardSheets(project, destinationBoard.id) : [];
  const destinationSheet = sheets.find((item) => item.id === sheetId)?.id ?? sheets[0]?.id;
  const canAssign = role === 'module' || role === 'component';
  const removedDestination = placementEdited && !!destination && !destinationBoard;
  const removedSheet = placementEdited && !!sheetId && !!destinationBoard && !sheets.some((item) => item.id === sheetId);

  const save = async () => {
    if (!entity || !name.trim() || busy || removedDestination || removedSheet) return;
    setBusy(true);
    const sourceProject = project.id;
    let result: unknown = true;
    const patch = { ...(nameEdited ? { name: name.trim() } : {}), ...(descriptionEdited ? { description } : {}) };
    if (target.kind === 'board' && Object.keys(patch).length) result = await dispatch({ type: 'board.update', id: target.boardId, patch });
    else if (target.kind === 'sheet' && Object.keys(patch).length) result = await dispatch({ type: 'schematic.sheet.update', boardId: target.boardId, id: target.sheetId, patch });
    else if (part) {
      if (nameEdited && name.trim() !== part.name) result = await dispatch({ type: 'part.update', id: part.id, patch: { name: name.trim() } });
      if (result && canAssign && placementEdited && useApp.getState().project?.id === sourceProject) {
        const oldBoard = boardOfPart(project, part.id);
        if (destinationBoard && oldBoard === destinationBoard.id && location?.sheetId !== destinationSheet) result = await dispatch({ type: 'schematic.sheet.assign', boardId: destinationBoard.id, sheetId: destinationSheet!, partIds: [part.id] });
        else if (destinationBoard && oldBoard !== destinationBoard.id) result = await dispatch({ type: 'board.assign', partIds: [part.id], boardId: destinationBoard.id, schematicSheetId: destinationSheet });
        else if (!destinationBoard && role === 'module' && oldBoard !== null) result = await dispatch({ type: 'board.assign', partIds: [part.id], boardId: null });
        if (result && destinationBoard) navigate({ section: 'boards', boardId: destinationBoard.id, sheetId: destinationSheet, assemblyId: null });
      }
    }
    setBusy(false);
    if (result && useApp.getState().project?.id === sourceProject) close();
  };
  const title = target.kind === 'board' ? 'Manage control board' : target.kind === 'sheet' ? 'Manage schematic sheet' : role === 'actuator' ? 'Manage actuator' : role === 'battery' ? 'Manage battery' : role === 'module' ? 'Manage module' : 'Manage component';
  return <SchematicModal title={title} description={target.kind === 'sheet' ? 'A schematic page belongs to one physical board.' : part ? 'This is one shared part in the robot.' : 'The board and all of its sheets stay together.'} close={close}>
    {!entity ? <><div className="schematic-dialog-body"><p className="dialog-note">This item was removed while the dialog was open.</p></div><footer><button className="btn" onClick={close}>Close</button></footer></> : <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body"><label htmlFor="schematic-edit-name">Name</label><input id="schematic-edit-name" data-autofocus autoFocus required maxLength={120} value={name} onChange={(event) => { setNameEdited(true); setName(event.target.value); }} />
        {target.kind !== 'part' && <><label htmlFor="schematic-edit-description">Description</label><textarea id="schematic-edit-description" value={description} onChange={(event) => { setDescriptionEdited(true); setDescription(event.target.value); }} /></>}
        {(target.kind === 'board' || target.kind === 'part' && role) && <p><button type="button" className="btn" disabled={nameEdited || descriptionEdited || placementEdited} title={nameEdited || descriptionEdited || placementEdited ? 'Save your changes before customizing the avatar' : 'Choose an icon, accent or image'} onClick={() => customize(target.kind === 'board' ? { kind: 'board', id: target.boardId } : { kind: 'part', id: target.partId })}>Customize avatar</button></p>}
        {target.kind === 'sheet' && board && <p className="dialog-note">{board.name} · {boardSheets(project, board.id).length} sheets. Renaming this sheet keeps its components and connections.</p>}
        {target.kind === 'board' && board && <p className="dialog-note">{boardSheets(project, board.id).length} sheets share this board’s PCB layout.</p>}
        {canAssign && <><label htmlFor="schematic-manage-board">{role === 'module' ? 'Mount on board' : 'Control board'}</label><select id="schematic-manage-board" value={removedDestination ? '__removed_board__' : destinationBoard?.id ?? ''} onChange={(event) => { setPlacementEdited(true); setDestination(event.target.value); setSheetId(''); }}><option value="" disabled={role === 'component'}>{role === 'module' ? 'Not mounted' : 'Choose a board…'}</option>{removedDestination && <option value="__removed_board__" disabled>This board was removed</option>}{boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{destinationBoard && <><label htmlFor="schematic-manage-sheet">Schematic sheet</label><select id="schematic-manage-sheet" value={removedSheet ? '__removed_sheet__' : destinationSheet} onChange={(event) => { setPlacementEdited(true); setSheetId(event.target.value); }}>{removedSheet && <option value="__removed_sheet__" disabled>This sheet was removed</option>}{sheets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></>}{destinationBoard && location?.boardId !== destinationBoard.id && <p className="dialog-note">Moving to another board clears this part’s previous PCB placement and affected copper.</p>}</>}
        {role === 'module' && <div className="dialog-callout">The library defines this module’s internal pinout. Its external connections and board placement remain editable.</div>}
        {(role === 'actuator' || role === 'battery') && <p className="dialog-note">One device workspace. Additional editable schematic sheets belong to control boards.</p>}
      </div>
      <footer>{target.kind === 'sheet' && board && <button type="button" className="btn" onClick={() => manage({ kind: 'board', boardId: board.id })}>Manage board</button>}<button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!name.trim() || busy || removedDestination || removedSheet || placementEdited && role === 'component' && !destinationBoard}>{busy ? 'Saving…' : 'Save changes'}</button></footer>
    </form>}
  </SchematicModal>;
}
