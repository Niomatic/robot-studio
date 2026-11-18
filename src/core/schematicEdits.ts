import { projectBoards } from './boards';
import { electricalRole } from './electricalRole';
import { boardSheets, editableBoardSheets, schematicSheetOfPart } from './schematicSheets';
import type { ModuleLookup, Net, Project, SchematicSheet } from './types';

/**
 * When a schematic sheet, or the electrical side of a part, last changed. Nothing is stamped by
 * hand: after every command the pages and parts whose drawing differs from before get the time
 * of that command. Undo brings back the times with the content.
 */

interface Face { face: string; sheet: string | null }

/** Each electrical part as what its symbol and its row show: name, part, page, place, avatar, pins, connections and how they are drawn. */
function faces(project: Project, lookup: ModuleLookup): Map<string, Face> {
  const nets = new Map<string, Net[]>();
  for (const net of project.nets) for (const node of net.nodes) {
    const list = nets.get(node.partId) ?? [];
    if (!list.includes(net)) list.push(net);
    nets.set(node.partId, list);
  }
  const out = new Map<string, Face>();
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!electricalRole(def)) continue;
    const at = schematicSheetOfPart(project, part.id);
    const sheet = at ? `${at.boardId}/${at.sheetId}` : null;
    out.set(part.id, { sheet, face: JSON.stringify([part.name, part.moduleId, sheet, part.schematic ?? null, part.schematicAppearance ?? null, def!.pins, (nets.get(part.id) ?? []).map((net) => [net, project.schematicWires?.[net.id] ?? null, !!project.schematicLabels?.includes(net.id)])]) });
  }
  return out;
}

const pageFace = (sheet: SchematicSheet) => JSON.stringify([sheet.name, sheet.description ?? null, sheet.notes ?? null, sheet.shapes ?? null, sheet.frame ?? null, sheet.buses ?? null]);

/** Stamps `now` on the parts and sheets of `after` whose drawing is not what it was in `before`. */
export function stampSchematicEdits(before: Project, after: Project, lookupBefore: ModuleLookup, lookupAfter: ModuleLookup, now: string): void {
  const was = faces(before, lookupBefore);
  const is = faces(after, lookupAfter);
  const touched = new Set<string>();
  for (const part of after.parts) {
    const current = is.get(part.id);
    const previous = was.get(part.id);
    if (!current || previous?.face === current.face) continue;
    part.schematicEditedAt = now;
    if (current.sheet) touched.add(current.sheet);
    if (previous?.sheet) touched.add(previous.sheet);
  }
  for (const [id, previous] of was) if (!is.has(id) && previous.sheet) touched.add(previous.sheet);
  const pages = new Map<string, string>(projectBoards(before).flatMap((board) => boardSheets(before, board.id).map((sheet): [string, string] => [`${board.id}/${sheet.id}`, pageFace(sheet)])));
  for (const board of projectBoards(after)) for (const sheet of boardSheets(after, board.id)) {
    const key = `${board.id}/${sheet.id}`;
    if (!touched.has(key) && pages.get(key) === pageFace(sheet)) continue;
    editableBoardSheets(after, board.id).sheets.find((item) => item.id === sheet.id)!.editedAt = now;
  }
}

/** The latest of several edit times; null when none was recorded. */
export const latestEdit = (times: (string | undefined)[]): string | null => times.reduce<string | null>((last, time) => time && (!last || time > last) ? time : last, null);

/** A sample is what its code builds, not something edited: it carries no edit times. */
export function clearSchematicEdits(project: Project): void {
  for (const part of project.parts) delete part.schematicEditedAt;
  for (const board of project.boards ?? []) for (const sheet of board.sheets ?? []) delete sheet.editedAt;
}
