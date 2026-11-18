import { normalizeBuses } from './schematicBuses';
import { boardById, boardOfPart, partsForBoard, projectBoards, projectForBoard } from './boards';
import type { Board, PartInstance, Project, SchematicSheet } from './types';
import { normalizeNotes } from './schematicNotes';
import { normalizeShapes } from './schematicShapes';
import { normalizeFrame } from './schematicFrame';

export const DEFAULT_SCHEMATIC_SHEET_ID = 'SCH1';
/** An edit time as commands write it (core/schematicEdits.ts): an ISO time in UTC. */
export const isEditTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
const firstSheet = (): SchematicSheet => ({ id: DEFAULT_SCHEMATIC_SHEET_ID, name: 'Main schematic' });
const withNotes = (notes: SchematicSheet['notes']) => (notes ? { notes } : {});
/** A page's shapes and frame, checked: present only when it has them. */
function drawn(sheet: SchematicSheet, where: string): Pick<SchematicSheet, 'shapes' | 'frame' | 'buses'> {
  const shapes = normalizeShapes(sheet.shapes, where), frame = normalizeFrame(sheet.frame, where), buses = normalizeBuses(sheet.buses, where);
  return { ...(shapes ? { shapes } : {}), ...(frame ? { frame } : {}), ...(buses ? { buses } : {}) };
}

/** A legacy physical board has one implicit drawing, without duplicating its PCB or nets. */
export function boardSheets(project: Project, boardId?: string): SchematicSheet[] {
  const board = boardById(project, boardId);
  return board.sheets?.length ? board.sheets : [firstSheet()];
}

export function schematicSheetById(project: Project, boardId?: string, sheetId?: string): SchematicSheet {
  const sheets = boardSheets(project, boardId);
  const sheet = sheetId === undefined ? sheets[0] : sheets.find((item) => item.id === sheetId);
  if (!sheet) throw new Error(`Schematic sheet "${sheetId}" does not exist on ${boardById(project, boardId).id}. Sheets: ${sheets.map((item) => item.id).join(', ')}.`);
  return sheet;
}

export function schematicSheetOfPart(project: Project, partId: string): { boardId: string; sheetId: string } | null {
  const boardId = boardOfPart(project, partId);
  if (boardId === null) return null;
  const part = project.parts.find((item) => item.id === partId)!;
  const sheets = boardSheets(project, boardId);
  return { boardId, sheetId: sheets.find((sheet) => sheet.id === part.schematicSheetId)?.id ?? sheets[0].id };
}

export function partsForSchematicSheet(project: Project, boardId: string, sheetId?: string): PartInstance[] {
  const sheet = schematicSheetById(project, boardId, sheetId);
  // As schematicSheetOfPart says it, for the board's parts at once: a page the part names, else the board's first.
  const sheets = boardSheets(project, boardId), named = new Set(sheets.map((item) => item.id));
  return partsForBoard(project, boardId).filter((part) => (part.schematicSheetId && named.has(part.schematicSheetId) ? part.schematicSheetId : sheets[0].id) === sheet.id);
}

/** Drawing-only projection. The board's complete PCB remains canonical and is never split by page. */
export function projectForSchematicSheet(project: Project, boardId?: string, sheetId?: string): Project {
  const board = boardById(project, boardId);
  const parts = partsForSchematicSheet(project, board.id, sheetId);
  const ids = new Set(parts.map((part) => part.id));
  return { ...projectForBoard(project, board.id), parts, nets: project.nets.map((net) => ({ ...net, nodes: net.nodes.filter((node) => ids.has(node.partId)) })).filter((net) => net.nodes.length) };
}

/** Commands mutate an already cloned project; materialize only the metadata being edited. */
export function editableBoardSheets(project: Project, boardId: string): Board & { sheets: SchematicSheet[] } {
  boardById(project, boardId);
  if (!project.boards?.length) project.boards = projectBoards(project).map((board) => ({ ...board }));
  const board = project.boards.find((item) => item.id === boardId)!;
  if (!board.sheets?.length) board.sheets = boardSheets(project, boardId).map((sheet) => ({ ...sheet }));
  return board as Board & { sheets: SchematicSheet[] };
}

/** Validate page metadata after board normalization, preserving every physical/electrical reference. */
export function normalizeSchematicSheets(project: Project): void {
  for (const board of projectBoards(project)) {
    if (board.sheets === undefined) continue;
    if (!Array.isArray(board.sheets)) throw new Error(`Schematic sheets of ${board.id} must be a list.`);
    const ids = new Set<string>();
    const sheets = board.sheets.map((sheet): SchematicSheet => {
      if (!sheet || typeof sheet.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(sheet.id) || typeof sheet.name !== 'string' || !sheet.name.trim() || sheet.name.trim().length > 120) throw new Error(`A schematic sheet of ${board.id} needs a stable ID and a name of 1 to 120 characters.`);
      if (ids.has(sheet.id)) throw new Error(`Schematic sheet ${sheet.id} is repeated on ${board.id}.`);
      ids.add(sheet.id);
      if (sheet.description !== undefined && typeof sheet.description !== 'string') throw new Error(`Description of ${board.id}/${sheet.id} must be text.`);
      return { id: sheet.id, name: sheet.name.trim(), ...(sheet.description !== undefined ? { description: sheet.description } : {}), ...(isEditTime(sheet.editedAt) ? { editedAt: sheet.editedAt } : {}), ...withNotes(normalizeNotes(sheet.notes, `${board.id}/${sheet.id}`)), ...drawn(sheet, `${board.id}/${sheet.id}`) };
    });
    if (sheets.length) board.sheets = [sheets.find((sheet) => sheet.id === DEFAULT_SCHEMATIC_SHEET_ID) ?? firstSheet(), ...sheets.filter((sheet) => sheet.id !== DEFAULT_SCHEMATIC_SHEET_ID)];
    else delete board.sheets;
  }
  for (const part of project.parts) {
    if (part.schematicEditedAt !== undefined && !isEditTime(part.schematicEditedAt)) delete part.schematicEditedAt;
    if (part.schematicSheetId === undefined) continue;
    const boardId = boardOfPart(project, part.id);
    if (boardId === null || !boardSheets(project, boardId).some((sheet) => sheet.id === part.schematicSheetId)) delete part.schematicSheetId;
  }
}
