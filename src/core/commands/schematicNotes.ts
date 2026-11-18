import { MAX_NOTES, noteCoordinate, noteText, type SchematicNote } from '../schematicNotes';
import { editableBoardSheets, schematicSheetById } from '../schematicSheets';
import type { Project } from '../types';
import { nextSeqId } from './shared';

/** Notes written on a board's schematic page (brief 166): drawing only, one Undo step each. */
export type SchematicNoteCommand =
  /** Writes a new note (no id: x, y and text are needed) or changes one; `frame` false takes its frame away. */
  | { type: 'schematic.note.set'; boardId: string; sheetId: string; id?: string; x?: number; y?: number; text?: string; frame?: boolean }
  | { type: 'schematic.note.remove'; boardId: string; sheetId: string; ids: string[] };

function pageOf(project: Project, boardId: string, sheetId: string) {
  const sheet = schematicSheetById(project, boardId, sheetId);
  return editableBoardSheets(project, boardId).sheets.find((item) => item.id === sheet.id)!;
}

export function applySchematicNoteCommand(project: Project, command: SchematicNoteCommand): Record<string, unknown> {
  const page = pageOf(project, command.boardId, command.sheetId);
  const notes = page.notes ?? [];
  if (command.type === 'schematic.note.remove') {
    if (!Array.isArray(command.ids) || !command.ids.length) throw new Error('Name the notes to remove.');
    for (const id of command.ids) if (!notes.some((note) => note.id === id)) throw new Error(`There is no note ${id} on ${command.boardId}/${page.id}. Notes: ${notes.map((note) => note.id).join(', ') || 'none'}.`);
    const kept = notes.filter((note) => !command.ids.includes(note.id));
    if (kept.length) page.notes = kept; else delete page.notes;
    return { removed: command.ids, boardId: command.boardId, sheetId: page.id };
  }
  if (command.frame !== undefined && typeof command.frame !== 'boolean') throw new Error('frame is true (a frame round the note) or false.');
  let note: SchematicNote;
  if (command.id === undefined) {
    if (command.x === undefined || command.y === undefined || command.text === undefined) throw new Error('A new note needs x, y and its text.');
    if (notes.length >= MAX_NOTES) throw new Error(`A page holds at most ${MAX_NOTES} notes.`);
    note = { id: nextSeqId(notes, 'T'), x: noteCoordinate(command.x, 'x'), y: noteCoordinate(command.y, 'y'), text: noteText(command.text), ...(command.frame ? { frame: true as const } : {}) };
    page.notes = [...notes, note];
  } else {
    const found = notes.find((item) => item.id === command.id);
    if (!found) throw new Error(`There is no note ${command.id} on ${command.boardId}/${page.id}. Notes: ${notes.map((item) => item.id).join(', ') || 'none'}.`);
    note = { ...found };
    if (command.x !== undefined) note.x = noteCoordinate(command.x, 'x');
    if (command.y !== undefined) note.y = noteCoordinate(command.y, 'y');
    if (command.text !== undefined) note.text = noteText(command.text);
    if (command.frame === true) note.frame = true;
    else if (command.frame === false) delete note.frame;
    page.notes = notes.map((item) => (item.id === note.id ? note : item));
  }
  return { id: note.id, boardId: command.boardId, sheetId: page.id, note };
}
