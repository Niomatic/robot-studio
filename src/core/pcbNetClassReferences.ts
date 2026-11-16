import { boardLayout, projectBoards, projectForBoard } from './boards';
import type { Project } from './types';

/** Assignment follows electrical membership, never physical placement or a name pattern. */
export function prunePcbNetClassReferences(project: Project): void {
  for (const board of projectBoards(project)) {
    const pcb = boardLayout(project, board.id);
    if (!pcb.netClasses) continue;
    const known = new Set(projectForBoard(project, board.id).nets.map((net) => net.id));
    pcb.netClasses.assignments = pcb.netClasses.assignments.filter((assignment) => known.has(assignment.netId));
  }
}

/** A merge with incompatible explicit classes needs a deliberate choice by the designer. */
export function mergePcbNetClassReferences(project: Project, keepNetId: string, removedNetId: string): void {
  for (const board of projectBoards(project)) {
    const config = boardLayout(project, board.id).netClasses;
    if (!config) continue;
    const keep = config.assignments.find((assignment) => assignment.netId === keepNetId), removed = config.assignments.find((assignment) => assignment.netId === removedNetId);
    if (keep && removed && keep.classId !== removed.classId) throw new Error(`${board.name}: merging these nets would combine different net classes. Choose one class before connecting them.`);
  }
  for (const board of projectBoards(project)) {
    const config = boardLayout(project, board.id).netClasses;
    if (!config) continue;
    const keep = config.assignments.some((assignment) => assignment.netId === keepNetId);
    config.assignments = config.assignments.flatMap((assignment) => assignment.netId !== removedNetId ? [assignment] : keep ? [] : [{ ...assignment, netId: keepNetId }]);
  }
}
