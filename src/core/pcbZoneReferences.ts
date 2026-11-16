import { boardLayout, projectBoards, projectForBoard } from './boards';
import type { Project } from './types';

/** Region copper follows the same board-local electrical ownership as traces. */
export function prunePcbZoneReferences(project: Project): void {
  for (const board of projectBoards(project)) {
    const pcb = boardLayout(project, board.id);
    if (!pcb.zones?.length && !pcb.stitching?.length) continue;
    const nets = new Set(projectForBoard(project, board.id).nets.map((net) => net.id));
    if (pcb.zones) pcb.zones = pcb.zones.filter((zone) => nets.has(zone.netId));
    if (pcb.stitching) {
      pcb.stitching = pcb.stitching.filter((item) => nets.has(item.netId));
      if (!pcb.stitching.length) delete pcb.stitching;
    }
    for (const via of pcb.vias) if (via.stitch !== undefined && !pcb.stitching?.some((item) => item.id === via.stitch)) delete via.stitch;
  }
}
