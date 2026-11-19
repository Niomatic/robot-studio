import { boardById, boardLayout, projectForBoard } from '../boards';
import type { Command, CommandOutcome } from '../commands';
import { alignedPlacements, type PcbAlign } from '../pcbAlign';
import { makeLookup } from '../project';
import type { ModuleLookup, PcbPlacement, PcbSide, Project } from '../types';

/**
 * Several components moved as one step (brief 159): a group dragged together, or aligned or distributed. Each placement goes
 * through the board's own `pcb.place`, with its lock and its guard; a locked one refuses the whole step.
 */
export type PcbArrangeCommand = (
  | { type: 'pcb.place.many'; placements: { partId: string; x: number; y: number; rotation?: number; side?: PcbSide }[]; expected?: Record<string, PcbPlacement> }
  | { type: 'pcb.align'; ids: string[]; how: PcbAlign }
) & { projectId?: string; boardId?: string };

export function arrangePcb(project: Project, command: PcbArrangeCommand, library: ModuleLookup, apply: (project: Project, command: Command, library: ModuleLookup) => CommandOutcome): CommandOutcome {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the components moved. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  const moves = command.type === 'pcb.align' ? alignedPlacements(projectForBoard(project, boardId), makeLookup(project, library), command.ids, command.how) : command.placements;
  if (!Array.isArray(moves) || !moves.length || moves.length > 512) throw new Error('Give 1–512 placements.');
  if (new Set(moves.map((move) => move.partId)).size !== moves.length) throw new Error('A component is named twice.');
  const locked = moves.filter((move) => pcb.placements[move.partId]?.locked).map((move) => move.partId);
  if (locked.length) throw new Error(`${locked.join(', ')} ${locked.length > 1 ? 'are' : 'is'} locked in place. Unlock ${locked.length > 1 ? 'them' : 'it'} first.`);
  let next = project;
  for (const move of moves) {
    const expected = command.type === 'pcb.align' ? pcb.placements[move.partId] : command.expected?.[move.partId];
    next = apply(next, { type: 'pcb.place', boardId, ...move, ...(expected !== undefined ? { expected } : {}) } as Command, library).project;
  }
  return { project: next, result: { boardId, moved: moves.map((move) => move.partId) } };
}
