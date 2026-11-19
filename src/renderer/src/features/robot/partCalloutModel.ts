import { boardById, boardLayout, boardOfPart } from '@core/boards';
import { GROUP_INFO, groupOf } from '@core/groups';
import { codeEntry } from '@core/sketch';
import type { ModuleLookup, Project } from '@core/types';
import type { CalloutContent } from '@/three/Callout';

/** What the callout of an electrical part in the robot says (brief 183), and where it leads: its schematic, its PCB, its code. */
export interface PartCallout extends CalloutContent {
  /** The board it is soldered to, where its footprint is placed: the PCB is a way on. */
  pcb: string | null;
  code?: { path: string; files: number };
}

/**
 * A part with pins — a motor, a servo, a board, a module, a battery — is called out when it is selected in the robot: its group,
 * how far it is wired, the board it is on. A part without pins (a plate, a screw) and a wire are not: they have no schematic.
 */
export function partCallout(project: Project, lookup: ModuleLookup, partId: string): PartCallout | null {
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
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
