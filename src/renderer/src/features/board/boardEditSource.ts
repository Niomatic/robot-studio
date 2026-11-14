import { boardById, boardLayout, boardOfPart, projectBoards } from '@core/boards';
import type { PcbPlacement, Project } from '@core/types';
import { boardConfigurationDraft } from './boardConfigurationDraft';

export interface BoardEditSource { projectId: string; boardId: string }
export const samePlacement = (a: PcbPlacement | null | undefined, b: PcbPlacement | null | undefined): boolean => a?.x === b?.x && a?.y === b?.y && a?.rotation === b?.rotation && a?.side === b?.side;
export const placementBoardIdentity = (project: Project, boardId: string): string => JSON.stringify(boardConfigurationDraft(boardLayout(project, boardId)));

export function boardEditConflict(project: Project | null, source: BoardEditSource): string | null {
  if (!project || project.id !== source.projectId) return 'The project changed. This PCB edit was cancelled.';
  if (!projectBoards(project).some((board) => board.id === source.boardId)) return 'This board was removed. The PCB edit was cancelled.';
  return null;
}

/** Old canvas events cannot commit after a shared navigation change, even before React renders it. */
export function boardInteractionConflict(project: Project | null, source: BoardEditSource, selected: string | null, mode: '2d' | '3d'): string | null {
  const conflict = boardEditConflict(project, source);
  if (conflict || !project) return conflict;
  const current = projectBoards(project).some((board) => board.id === selected) ? selected : boardById(project).id;
  return mode !== '2d' || current !== source.boardId ? 'The PCB view changed. The unfinished edit was cancelled.' : null;
}

export function placementEditConflict(project: Project | null, source: BoardEditSource, partId: string, previous: PcbPlacement | null): string | null {
  const conflict = boardEditConflict(project, source);
  if (conflict || !project) return conflict;
  if (!project.parts.some((part) => part.id === partId) || boardOfPart(project, partId) !== source.boardId) return 'This component moved to another board or was removed. The placement edit was cancelled.';
  return samePlacement(boardLayout(project, source.boardId).placements[partId], previous) ? null : 'This placement changed elsewhere. The PCB edit was cancelled.';
}
