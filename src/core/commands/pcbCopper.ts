import { boardById, boardLayout, projectForBoard } from '../boards';
import { pcbNetRules } from '../pcbNetRules';
import { attachPcbZoneFill, type PcbZoneFill } from '../pcbZones';
import type { ModuleLookup, PcbTrace, PcbVia, Project } from '../types';

/**
 * The size of one piece of existing copper (brief 152): a track's width, or a via's copper diameter and hole.
 * `expected` is the record as it was read, so a change made meanwhile refuses the edit; `zoneFill` is KiCad's
 * fill of the board with the new size, when the board has pours.
 */
export type PcbCopperCommand = {
  type: 'pcb.copper.set'; id: string; width?: number; diameter?: number; drill?: number;
  expected?: PcbTrace | PcbVia; zoneFill?: PcbZoneFill;
} & { projectId?: string; boardId?: string };

const round = (value: number) => Math.round(value * 1000) / 1000;
const size = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** What a copper record is physically; equal records are the same copper. */
export function copperIdentity(item: PcbTrace | PcbVia | null | undefined): unknown[] | null {
  return !item ? null : 'points' in item ? [item.id, item.netId, item.layer, item.width, item.points] : [item.id, item.netId, item.at, item.drill, item.diameter];
}

export function applyPcbCopperCommand(project: Project, command: PcbCopperCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the copper edit. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  const trace = pcb.traces.find((item) => item.id === command.id), via = pcb.vias.find((item) => item.id === command.id);
  if (!trace && !via) throw new Error(`Copper ${command.id} is not on this board.`);
  if (command.expected !== undefined && JSON.stringify(copperIdentity(trace ?? via)) !== JSON.stringify(copperIdentity(command.expected))) throw new Error(`Copper ${command.id} changed since it was selected. Select it again.`);
  const rules = pcbNetRules(projectForBoard(project, boardId), lookup, (trace ?? via)!.netId);
  if (trace) {
    if (command.diameter !== undefined || command.drill !== undefined) throw new Error('A track has a width; diameter and drill belong to a via.');
    if (!size(command.width) || command.width < .1 || command.width > 10) throw new Error('Track width must be between 0.1 and 10 mm.');
    if (rules.classId && (command.width < rules.minWidth - 1e-9 || command.width > rules.maxWidth + 1e-9)) throw new Error(`This net's class requires a track width between ${rules.minWidth} and ${rules.maxWidth} mm.`);
    trace.width = round(command.width);
  } else {
    if (command.width !== undefined) throw new Error('A via has a diameter and a drill; width belongs to a track.');
    if (command.diameter === undefined && command.drill === undefined) throw new Error('Give the via a new diameter, drill or both.');
    const diameter = command.diameter ?? via!.diameter, drill = command.drill ?? via!.drill;
    if (!size(diameter) || !size(drill) || drill < .2 || diameter - drill < .2 - 1e-9 || diameter > 5) throw new Error('A via needs a hole of at least 0.2 mm and copper at least 0.2 mm wider than the hole (at most 5 mm).');
    if (rules.classId && (drill < rules.viaDrill - 1e-9 || diameter < rules.viaDiameter - 1e-9)) throw new Error(`This net's class requires at least ${rules.viaDrill} mm via drill and ${rules.viaDiameter} mm diameter.`);
    via!.diameter = round(diameter); via!.drill = round(drill);
  }
  if (command.zoneFill !== undefined) attachPcbZoneFill(project, lookup, command.zoneFill, command.zoneFill.source, boardId);
  const item = trace ?? via!;
  return { boardId, id: item.id, ...(trace ? { width: trace.width } : { diameter: via!.diameter, drill: via!.drill }) };
}
