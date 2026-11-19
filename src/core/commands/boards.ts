import { assignBoardParts, boardById, emptyBoardLayout, partsForBoard, projectBoards } from '../boards';
import type { ModuleLookup, Project } from '../types';
import { schematicSheetById } from '../schematicSheets';
import { PCB_UNITS, type PcbUnits } from '../pcbUnits';
import { nextSeqId } from './shared';

export type BoardCommand =
  | { type: 'board.create'; name: string; description?: string; width?: number; height?: number; units?: PcbUnits; regionRebuild?: 'auto' }
  | { type: 'board.update'; id: string; patch: { name?: string; description?: string } }
  | { type: 'board.remove'; id: string }
  | { type: 'board.assign'; partIds: string[]; boardId: string | null; schematicSheetId?: string };

function nameOf(value: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) throw new Error('Board name must contain 1 to 120 characters.');
  return value.trim();
}

export function applyBoardCommand(project: Project, command: BoardCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (command.type === 'board.assign') {
    if (!Array.isArray(command.partIds) || !command.partIds.length || !command.partIds.every((id) => typeof id === 'string' && id.length)) throw new Error('Give at least one part ID to assign.');
    if (command.schematicSheetId !== undefined) {
      if (command.boardId === null) throw new Error('A schematic sheet needs a physical board.');
      schematicSheetById(project, command.boardId, command.schematicSheetId);
    }
    assignBoardParts(project, command.partIds, command.boardId, lookup);
    if (command.schematicSheetId !== undefined) for (const part of project.parts) if (command.partIds.includes(part.id)) part.schematicSheetId = command.schematicSheetId;
    return { partIds: [...new Set(command.partIds)], boardId: command.boardId, ...(command.schematicSheetId !== undefined ? { schematicSheetId: command.schematicSheetId } : {}) };
  }
  if (command.type === 'board.create') {
    const name = nameOf(command.name);
    if (command.description !== undefined && typeof command.description !== 'string') throw new Error('Board description must be text.');
    const width = command.width ?? 100;
    const height = command.height ?? 80;
    if (![width, height].every((value) => Number.isFinite(value) && value >= 5 && value <= 1000)) throw new Error('Board width and height must be between 5 and 1000 mm.');
    if (!project.boards?.length) project.boards = projectBoards(project).map((board) => ({ ...board }));
    const id = nextSeqId(project.boards, 'PCB');
    // A new board starts in the units and the way of rebuilding its regions the person chose (brief 180).
    if (command.units !== undefined && !PCB_UNITS.includes(command.units)) throw new Error('Board units are mm, mil or in.');
    if (command.regionRebuild !== undefined && command.regionRebuild !== 'auto') throw new Error('regionRebuild is "auto", or absent for when asked.');
    const pcb = { ...emptyBoardLayout(width, height), ...(command.units && command.units !== 'mm' ? { units: command.units } : {}), ...(command.regionRebuild ? { regionRebuild: command.regionRebuild } : {}) };
    project.boards.push({ id, name, ...(command.description ? { description: command.description } : {}), pcb });
    return { id, boardId: id };
  }
  const board = boardById(project, command.id);
  if (command.type === 'board.remove') {
    if (board.id === projectBoards(project)[0].id) throw new Error('The first board cannot be removed; its layout is the legacy carrier board.');
    const members = partsForBoard(project, board.id);
    for (const part of members) { delete part.boardId; delete part.schematicSheetId; }
    project.boards = project.boards!.filter((other) => other.id !== board.id);
    return { removed: board.id, unassigned: members.map((part) => part.id) };
  }
  if (!project.boards?.length) project.boards = projectBoards(project).map((entry) => ({ ...entry }));
  const record = project.boards.find((entry) => entry.id === board.id)!;
  if (command.patch.name !== undefined) record.name = nameOf(command.patch.name);
  if (command.patch.description !== undefined) {
    if (typeof command.patch.description !== 'string') throw new Error('Board description must be text.');
    record.description = command.patch.description;
  }
  return { id: record.id, boardId: record.id, name: record.name };
}
