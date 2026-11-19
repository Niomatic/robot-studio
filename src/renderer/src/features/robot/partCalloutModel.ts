import { boardOfRobotPart, staleBoards } from '@core/boardModule';
import { boardById, boardLayout, boardOfPart, projectBoards } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { boardSheets } from '@core/schematicSheets';
import { GROUP_INFO, groupOf } from '@core/groups';
import { codeEntry } from '@core/sketch';
import type { ModuleLookup, Project } from '@core/types';
import type { CalloutContent } from '@/three/Callout';

/** What the callout of an electrical part in the robot says (brief 183), and where it leads: its schematic, its PCB, its code. */
export interface PartCallout extends CalloutContent {
  /** The board it is soldered to, where its footprint is placed: the PCB is a way on. */
  pcb: string | null;
  code?: { path: string; files: number };
  /** It is a circuit board, one component with what it carries (brief 189): it leads to where it is designed — its PCB, and its
   * schematic, which opens on its page or, with more than one, on the list of them. */
  board?: { id: string; pages: number };
}

const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** A circuit board in the robot: which board it is, its size, layers and what it carries, and whether it is as its PCB is. */
function boardCallout(project: Project, lookup: ModuleLookup, partId: string, name: string, boardId: string): PartCallout {
  const board = boardById(project, boardId), pcb = boardLayout(project, boardId), stack = pcbConfiguration(pcb).stackup;
  const facts = [`${pcb.width} × ${pcb.height} mm`, many(stack.copperLayers, 'layer'), many(Object.keys(pcb.placements).length, 'part')];
  if (staleBoards(project, lookup).includes(boardId)) facts.push('Its PCB changed');
  return { id: partId, title: name, detail: `${board.name} · ${boardId} · made from its PCB`, facts, pcb: boardId, board: { id: boardId, pages: boardSheets(project, boardId).length } };
}

/**
 * A part with pins — a motor, a servo, a board, a module, a battery — is called out when it is selected in the robot: its group,
 * how far it is wired, the board it is on. A part without pins (a plate, a screw) and a wire are not: they have no schematic.
 * A circuit board of the project is, though it has no pins of its own: its PCB and its schematic are where it is designed.
 */
export function partCallout(project: Project, lookup: ModuleLookup, partId: string): PartCallout | null {
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  const pcbOf = part && boardOfRobotPart(project, part);
  if (part && pcbOf && projectBoards(project).some((board) => board.id === pcbOf)) return boardCallout(project, lookup, part.id, part.name, pcbOf);
  if (!part || !def || part.route || !def.pins?.length) return null;
  const wired = new Set(project.nets.flatMap((net) => net.nodes.filter((node) => node.partId === partId).map((node) => node.pinId)));
  const boardId = boardOfPart(project, partId), placed = boardId ? !!boardLayout(project, boardId).placements[partId] : false;
  const facts = [GROUP_INFO[groupOf(part, def)].label, `${wired.size}/${def.pins.length} pins wired`, boardId ? boardById(project, boardId).name : 'On no board'];
  return {
    id: partId, title: part.schematicAppearance?.title ?? part.name, detail: def.name, facts,
    pcb: placed ? boardId : null,
    ...(def.programmable ? { code: codeEntry(project, partId, def) } : {}),
  };
}
