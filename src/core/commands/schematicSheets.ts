import { boardOfPart } from '../boards';
import { editableBoardSheets, partsForSchematicSheet, schematicSheetById } from '../schematicSheets';
import type { Project } from '../types';
import { nextSeqId, partOf } from './shared';

export type SchematicSheetCommand =
  | { type: 'schematic.sheet.create'; boardId: string; name: string; description?: string }
  | { type: 'schematic.sheet.update'; boardId: string; id: string; patch: { name?: string; description?: string } }
  | { type: 'schematic.sheet.remove'; boardId: string; id: string }
  | { type: 'schematic.sheet.assign'; boardId: string; sheetId: string; partIds: string[] }
  /** Puts a page at another place in its board's order (brief 166); the first page stays first. */
  | { type: 'schematic.sheet.move'; boardId: string; id: string; to: number };

function nameOf(value: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) throw new Error('Schematic sheet name must contain 1 to 120 characters.');
  return value.trim();
}

export function applySchematicSheetCommand(project: Project, command: SchematicSheetCommand): Record<string, unknown> {
  if (command.type === 'schematic.sheet.assign') {
    const sheet = schematicSheetById(project, command.boardId, command.sheetId);
    if (!Array.isArray(command.partIds) || !command.partIds.length || !command.partIds.every((id) => typeof id === 'string' && id.length)) throw new Error('Give at least one part ID to move between schematic sheets.');
    const parts = [...new Set(command.partIds)].map((id) => partOf(project, id));
    for (const part of parts) if (boardOfPart(project, part.id) !== command.boardId) throw new Error(`${part.id} does not belong to ${command.boardId}; use assign_to_board to move physical board membership first.`);
    for (const part of parts) part.schematicSheetId = sheet.id;
    return { boardId: command.boardId, sheetId: sheet.id, partIds: parts.map((part) => part.id) };
  }
  if (command.type === 'schematic.sheet.create') {
    const name = nameOf(command.name);
    if (command.description !== undefined && typeof command.description !== 'string') throw new Error('Schematic sheet description must be text.');
    const board = editableBoardSheets(project, command.boardId);
    const id = nextSeqId(board.sheets, 'SCH');
    board.sheets.push({ id, name, ...(command.description !== undefined ? { description: command.description } : {}) });
    return { id, sheetId: id, boardId: board.id };
  }
  const sheet = schematicSheetById(project, command.boardId, command.id);
  const board = editableBoardSheets(project, command.boardId);
  if (command.type === 'schematic.sheet.move') {
    const from = board.sheets.findIndex((item) => item.id === sheet.id);
    if (from === 0) throw new Error('The first page of a board stays first: it holds what has no page of its own.');
    if (!Number.isInteger(command.to)) throw new Error('to is the place the page goes to, counted from 0: 1 is second.');
    const to = Math.max(1, Math.min(board.sheets.length - 1, command.to));
    const [moved] = board.sheets.splice(from, 1);
    board.sheets.splice(to, 0, moved);
    return { boardId: board.id, sheetId: sheet.id, order: board.sheets.map((item) => item.id) };
  }
  if (command.type === 'schematic.sheet.remove') {
    if (sheet.id === board.sheets[0].id) throw new Error('The first schematic sheet cannot be removed.');
    const parts = partsForSchematicSheet(project, board.id, sheet.id);
    for (const part of parts) delete part.schematicSheetId;
    board.sheets = board.sheets.filter((item) => item.id !== sheet.id);
    return { removed: sheet.id, boardId: board.id, sheetId: board.sheets[0].id, moved: parts.map((part) => part.id) };
  }
  const record = board.sheets.find((item) => item.id === sheet.id)!;
  if (command.patch.name !== undefined) record.name = nameOf(command.patch.name);
  if (command.patch.description !== undefined) {
    if (typeof command.patch.description !== 'string') throw new Error('Schematic sheet description must be text.');
    record.description = command.patch.description;
  }
  return { id: record.id, sheetId: record.id, boardId: board.id, name: record.name };
}
