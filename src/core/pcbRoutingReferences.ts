import { boardLayout, projectBoards, projectForBoard } from './boards';
import type { Project } from './types';
import { prunePcbNetClassReferences } from './pcbNetClassReferences';

/** Deleted/moved electrical members cannot leave pair definitions referring to missing board nets. */
export function prunePcbRoutingReferences(project: Project): void {
  prunePcbNetClassReferences(project);
  for (const board of projectBoards(project)) {
    const pcb = boardLayout(project, board.id), routing = pcb.routing;
    if (!routing) continue;
    const known = new Set(projectForBoard(project, board.id).nets.map((net) => net.id));
    routing.pairs = routing.pairs.filter((pair) => known.has(pair.positiveNetId) && known.has(pair.negativeNetId));
    routing.lengthTargets = routing.lengthTargets.filter((target) => known.has(target.netId));
    const pairs = new Set(routing.pairs.map((pair) => pair.id));
    routing.pairTargets = routing.pairTargets.filter((target) => pairs.has(target.pairId));
  }
}
