import { boardById, boardLayout, projectForBoard } from '../boards';
import { attachPcbZoneFill, pcbZoneFillSource, type PcbZoneFill } from '../pcbZones';
import { normalizePcbStitching, stitchingLayers, type PcbStitching } from '../pcbStitching';
import { normalizePcbTeardrops, type PcbTeardrops } from '../pcbTeardrops';
import type { ModuleLookup, Project, Vec2 } from '../types';

export type PcbFinishingCommand = (
  /** Teardrop settings for the board; null takes them away. KiCad makes the copper at the next fill. */
  | { type: 'pcb.teardrops.set'; teardrops: Partial<PcbTeardrops> | null }
  /**
   * A via stitching and the vias it placed, as one change: the stitching's earlier vias are replaced. `vias` are
   * the centres the native job kept; `zoneFill` is KiCad's fill of the board with them, `expectedSource` the
   * board's physical source the job started from.
   */
  | { type: 'pcb.stitching.set'; stitching: Partial<PcbStitching> & Pick<PcbStitching, 'id' | 'netId'>; vias: Vec2[]; zoneFill?: PcbZoneFill; expectedSource?: string }
  | { type: 'pcb.stitching.remove'; id: string }
) & { projectId?: string; boardId?: string };

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Teardrops and stitching vias finish the copper; both are KiCad's at fill time and checked by its DRC. */
export function applyPcbFinishingCommand(project: Project, command: PcbFinishingCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the PCB edit. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  if (command.type === 'pcb.teardrops.set') {
    if (command.teardrops === null) delete pcb.teardrops;
    else pcb.teardrops = normalizePcbTeardrops({ ...pcb.teardrops, ...command.teardrops });
    return { boardId, teardrops: pcb.teardrops ?? null };
  }
  if (command.type === 'pcb.stitching.remove') {
    if (!pcb.stitching?.some((item) => item.id === command.id)) throw new Error(`Via stitching ${command.id} no longer exists on this board.`);
    const before = pcb.vias.length;
    pcb.vias = pcb.vias.filter((via) => via.stitch !== command.id);
    pcb.stitching = pcb.stitching.filter((item) => item.id !== command.id);
    if (!pcb.stitching.length) delete pcb.stitching;
    return { boardId, id: command.id, removedVias: before - pcb.vias.length };
  }
  if (command.expectedSource !== undefined && command.expectedSource !== pcbZoneFillSource(project, lookup, boardId)) throw new Error('The board changed while its vias were being stitched. Stitch it again.');
  const stitching = normalizePcbStitching(command.stitching, pcb);
  if (!projectForBoard(project, boardId).nets.some((net) => net.id === stitching.netId)) throw new Error('Via stitching needs a net of this board.');
  if (stitchingLayers(pcb, stitching.netId).length < 2) throw new Error('Via stitching ties pours of one net on two or more copper layers; this net has a pour on fewer.');
  if (!Array.isArray(command.vias) || command.vias.length > 5000) throw new Error('A stitching places at most 5000 vias.');
  const vias = command.vias.map((at, index) => {
    if (!Array.isArray(at) || at.length !== 2 || !at.every(Number.isFinite) || at[0] < 0 || at[1] < 0 || at[0] > pcb.width || at[1] > pcb.height) throw new Error(`Stitching via ${index + 1} must lie on the board.`);
    return { id: `${stitching.id}.${index + 1}`, netId: stitching.netId, at: [round(at[0]), round(at[1])] as Vec2, drill: stitching.drill, diameter: stitching.diameter, stitch: stitching.id };
  });
  const ids = new Set(vias.map((via) => via.id));
  pcb.vias = [...pcb.vias.filter((via) => via.stitch !== stitching.id && !ids.has(via.id)), ...vias];
  pcb.stitching = [...(pcb.stitching ?? []).filter((item) => item.id !== stitching.id), stitching];
  if (command.zoneFill !== undefined) attachPcbZoneFill(project, lookup, command.zoneFill, command.zoneFill.source, boardId);
  return { boardId, id: stitching.id, vias: vias.length, stitching };
}
