import { boardById, boardLayout } from '../boards';
import { isSmdPad, resolvedFootprint } from '../pcbFootprint';
import { padOverride, patchPadOverrides } from '../pcbPadOverrides';
import type { ModuleLookup, Project } from '../types';

/**
 * A pad's own solder mask and paste (brief 159): `pads` names pad numbers of one placed part, absent = all of them (paste only
 * where there is a land). A field left out keeps its value, null gives it back to the board, false covers the pad / takes
 * its paste away. One Undo step; the copper and its fill are not touched.
 */
export type PcbPadCommand = { type: 'pcb.pad.set'; partId: string; pads?: string[]; mask?: number | false | null; paste?: number | false | null; projectId?: string; boardId?: string };

export function applyPcbPadCommand(project: Project, command: PcbPadCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the pad was edited. Refresh the board.');
  if (command.mask === undefined && command.paste === undefined) throw new Error('Give mask, paste or both: a margin in mm, false, or null for the board\'s.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  const part = project.parts.find((item) => item.id === command.partId), def = part && lookup(part.moduleId);
  if (!part || !def || !pcb.placements[part.id]) throw new Error(`${command.partId} is not placed on board ${boardId}.`);
  const footprint = resolvedFootprint(def);
  if (command.pads !== undefined && (!Array.isArray(command.pads) || !command.pads.length || command.pads.some((pad) => typeof pad !== 'string'))) throw new Error('Name the pads by their numbers, or leave pads out for all of them.');
  const named = command.pads ? [...new Set(command.pads)] : footprint.pads.map((pad) => pad.number);
  const pads = named.map((number) => {
    const pad = footprint.pads.find((item) => item.number === number);
    if (!pad) throw new Error(`${part.id} has no pad ${number}; its pads are ${footprint.pads.map((item) => item.number).join(', ')}.`);
    return pad;
  });
  // Paste goes on surface-mount lands, and not on one its footprint gives none (a test pad).
  const lands = pads.filter((pad) => isSmdPad(pad) && pad.paste !== false);
  if (command.paste !== undefined && command.paste !== null) {
    if (!lands.length) throw new Error('Paste is printed on surface-mount lands only, and these pads take none: they are drilled, or their footprint has no paste.');
    if (command.pads && lands.length < pads.length) throw new Error(`Paste is printed on surface-mount lands only; ${pads.filter((pad) => !lands.includes(pad)).map((pad) => pad.number).join(', ')} ${pads.length - lands.length === 1 ? 'takes' : 'take'} none.`);
  }
  let next = patchPadOverrides(pcb.padOverrides, part.id, pads.map((pad) => pad.number), { mask: command.mask });
  if (command.paste !== undefined) next = patchPadOverrides(next, part.id, (command.paste === null ? pads : lands).map((pad) => pad.number), { paste: command.paste });
  if (next) pcb.padOverrides = next; else delete pcb.padOverrides;
  return { boardId, partId: part.id, pads: Object.fromEntries(pads.map((pad) => [pad.number, padOverride(pcb, part.id, pad.number) ?? null])) };
}
