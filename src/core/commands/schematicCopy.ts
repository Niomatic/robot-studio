import { boardById } from '../boards';
import { unionBounds, partWorldBounds } from '../geometry';
import { partSymbolLayout, SCH } from '../schematic';
import { touchesNothing } from '../schematicConnect';
import { netPowerKind } from '../schematicDrawing';
import { projectForSchematicSheet, schematicSheetById, schematicSheetOfPart } from '../schematicSheets';
import type { ModuleLookup, PartInstance, PinRef, Project } from '../types';
import { applyNetCommand } from './nets';
import { copyOf } from './parts';
import { AUTO_NET, defOf, partOf } from './shared';

/**
 * Copies of symbols on the schematic, as Altium pastes a piece of a circuit (Ctrl+C / Ctrl+V / Ctrl+D): the copies stand
 * to each other as the originals do, the connections among them are copied with their drawn wires, a pin on a supply or
 * ground stays on that supply, and a connection to anything that was not copied is left out. One step.
 */
export type SchematicCopyCommand = {
  type: 'schematic.copy';
  ids: string[];
  /** The sheet the copies go onto; each copy stays on its original's sheet when absent. */
  boardId?: string;
  sheetId?: string;
  /** Where the top-left of the copied symbols lands (sheet units); beside the originals, where nothing is touched, when absent. */
  at?: { x: number; y: number };
} | {
  /**
   * A piece of circuit repeated as channels (brief 166, S3), as Altium's multi-channel design: `count` more copies of the
   * symbols, each `step` (sheet units) on from the one before — across by default, the selection's width and a gap apart —
   * every copy with its own nets (NAME_2, NAME_3 …), supplies shared. One step.
   */
  type: 'schematic.repeat';
  ids: string[];
  count: number;
  step?: { dx: number; dy: number };
};

type Result = Record<string, unknown>;

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Where the copies go when nobody says: right of the originals, then further down, until no copy covers or touches anything. */
function besideOriginals(p: Project, lookup: ModuleLookup, sources: PartInstance[], boxes: Box[], onto?: { boardId: string; sheetId: string }): { dx: number; dy: number } {
  const extent = boxes.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }));
  const sheetOf = (part: PartInstance) => onto ?? schematicSheetOfPart(p, part.id);
  const sheets = new Map<string, Project>();
  const local = (part: PartInstance) => {
    const at = sheetOf(part);
    const id = at ? `${at.boardId}/${at.sheetId}` : '';
    if (!sheets.has(id)) sheets.set(id, at ? projectForSchematicSheet(p, at.boardId, at.sheetId) : p);
    return sheets.get(id)!;
  };
  const taken = (part: PartInstance) => local(part).parts.filter((other) => other.schematic).flatMap((other) => {
    const layout = partSymbolLayout(p, lookup, other);
    return layout ? [{ x0: other.schematic!.x + layout.bounds.x0, y0: other.schematic!.y + layout.bounds.y0, x1: other.schematic!.x + layout.bounds.x1, y1: other.schematic!.y + layout.bounds.y1 }] : [];
  });
  const width = snap(extent.x1 - extent.x0 + 60);
  const free = (dx: number, dy: number) => sources.every((part, i) => {
    const box = boxes[i], moved = { x0: box.x0 + dx, y0: box.y0 + dy, x1: box.x1 + dx, y1: box.y1 + dy };
    if (taken(part).some((other) => overlaps(moved, other))) return false;
    const at = part.schematic!;
    return touchesNothing(local(part), lookup, part, defOf(lookup, part.moduleId))({ x: at.x + dx, y: at.y + dy });
  });
  for (let column = 1; column <= 6; column++) for (let row = 0; row <= 40; row++) {
    const dx = width * column, dy = row * SCH.grid * 2;
    if (free(dx, dy)) return { dx, dy };
  }
  return { dx: width, dy: 0 };
}

/** The most copies one repeat makes: a channel a servo, eighteen for a hexapod, room to spare. */
export const MAX_REPEAT = 31;

export function applySchematicCopyCommand(p: Project, cmd: SchematicCopyCommand, lookup: ModuleLookup): Result {
  return cmd.type === 'schematic.repeat' ? repeat(p, cmd, lookup) : copy(p, cmd, lookup, 1);
}

function repeat(p: Project, cmd: Extract<SchematicCopyCommand, { type: 'schematic.repeat' }>, lookup: ModuleLookup): Result {
  if (!Number.isInteger(cmd.count) || cmd.count < 1 || cmd.count > MAX_REPEAT) throw new Error(`count is how many copies to add: 1 to ${MAX_REPEAT}.`);
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Name the symbols to repeat.');
  const sources = cmd.ids.map((id) => partOf(p, id));
  for (const part of sources) part.schematic ??= { x: 60, y: 40 };
  const left = Math.min(...sources.map((part) => part.schematic!.x)), top = Math.min(...sources.map((part) => part.schematic!.y));
  let step = cmd.step;
  if (step && (!Number.isFinite(step.dx) || !Number.isFinite(step.dy) || (!step.dx && !step.dy) || Math.abs(step.dx) > 1e4 || Math.abs(step.dy) > 1e4)) throw new Error('step is how far each copy is from the one before: dx, dy in sheet units, not both 0, within ±10000.');
  if (!step) {
    const boxes = sources.map((part) => { const layout = partSymbolLayout(p, lookup, part); return layout ? [part.schematic!.x + layout.bounds.x0, part.schematic!.x + layout.bounds.x1] : [part.schematic!.x, part.schematic!.x]; });
    step = { dx: snap(Math.max(...boxes.map((box) => box[1])) - Math.min(...boxes.map((box) => box[0])) + 80), dy: 0 };
  }
  const channels: Result[] = [];
  for (let n = 1; n <= cmd.count; n++) channels.push(copy(p, { type: 'schematic.copy', ids: cmd.ids, at: { x: left + step.dx * n, y: top + step.dy * n } }, lookup, n));
  return { channels: channels.map((channel) => ({ ids: channel.ids, nets: channel.nets })), ids: channels.flatMap((channel) => channel.ids as string[]), step: [step.dx, step.dy] };
}

/** One copy of the symbols; the nth of a repeat stands n times as far from the originals in 3D. */
function copy(p: Project, cmd: Extract<SchematicCopyCommand, { type: 'schematic.copy' }>, lookup: ModuleLookup, nth: number): Result {
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Name the symbols to copy.');
  if (new Set(cmd.ids).size !== cmd.ids.length) throw new Error('A part is named twice.');
  const sources = cmd.ids.map((id) => partOf(p, id));
  for (const part of sources) {
    if (part.route) throw new Error(`${part.id} is a wire of the robot, not a symbol: add another wire instead.`);
    if (!defOf(lookup, part.moduleId).pins?.length) throw new Error(`${part.id} has no symbol on the schematic: it has no electrical pins.`);
  }
  const onto = cmd.boardId !== undefined ? { boardId: boardById(p, cmd.boardId).id, sheetId: schematicSheetById(p, cmd.boardId, cmd.sheetId).id } : undefined;
  if (!onto && cmd.sheetId !== undefined) throw new Error('A sheet is named with its board: give boardId too.');
  if (cmd.at && (!Number.isFinite(cmd.at.x) || !Number.isFinite(cmd.at.y) || Math.abs(cmd.at.x) > 1e5 || Math.abs(cmd.at.y) > 1e5)) throw new Error('at is a place on the sheet: finite x and y within ±100000.');

  for (const part of sources) part.schematic ??= { x: 60, y: 40 };
  const layouts = sources.map((part) => partSymbolLayout(p, lookup, part)!);
  const boxes = sources.map((part, i) => ({ x0: part.schematic!.x + layouts[i].bounds.x0, y0: part.schematic!.y + layouts[i].bounds.y0, x1: part.schematic!.x + layouts[i].bounds.x1, y1: part.schematic!.y + layouts[i].bounds.y1 }));
  const { dx, dy } = cmd.at
    ? { dx: snap(cmd.at.x - Math.min(...sources.map((part) => part.schematic!.x))), dy: snap(cmd.at.y - Math.min(...sources.map((part) => part.schematic!.y))) }
    : besideOriginals(p, lookup, sources, boxes, onto);

  // In 3D the copies stand beside the originals, as part.duplicate puts them.
  const world = unionBounds(sources.map((part) => partWorldBounds(defOf(lookup, part.moduleId), part)));
  const shift = world ? world.max[0] - world.min[0] + 10 : 0;
  const copies = new Map<string, PartInstance>();
  for (const src of sources) {
    const copy = copyOf(p, lookup, src, defOf(lookup, src.moduleId), shift * nth, onto, { x: src.schematic!.x + dx, y: src.schematic!.y + dy });
    // A copy looks like its original on the sheet: its flags, its picture and its title.
    if (src.schematic!.noConnect?.length) copy.schematic!.noConnect = [...src.schematic!.noConnect];
    if (src.schematicAppearance) copy.schematicAppearance = structuredClone(src.schematicAppearance);
    copies.set(src.id, copy);
  }
  const copied = (ref: PinRef): PinRef | null => copies.has(ref.partId) ? { partId: copies.get(ref.partId)!.id, pinId: ref.pinId } : null;

  // The connections among the copies, read from the nets as they were before any copy joined one.
  const nets: string[] = [];
  for (const net of p.nets.filter((item) => item.nodes.some((node) => copies.has(node.partId)))) {
    const pins = net.nodes.map(copied).filter((ref): ref is PinRef => !!ref);
    if (netPowerKind(p, lookup, net)) {
      const joined = applyNetCommand(p, { type: 'net.connect', pins, net: net.id }, lookup);
      nets.push(String(joined.net));
      continue;
    }
    if (pins.length < 2) continue;
    const made = applyNetCommand(p, { type: 'net.connect', pins, ...(AUTO_NET.test(net.name) ? {} : { name: net.name }) }, lookup);
    nets.push(String(made.net));
    const drawn = (p.schematicWires?.[net.id] ?? []).filter((wire) => copies.has(wire.from.partId) && copies.has(wire.to.partId));
    if (drawn.length) p.schematicWires![String(made.netId)] = drawn.map((wire) => ({ from: copied(wire.from)!, to: copied(wire.to)!, via: wire.via.map(([x, y]) => [x + dx, y + dy]) }));
  }
  return { copies: Object.fromEntries([...copies].map(([from, copy]) => [from, copy.id])), ids: [...copies.values()].map((copy) => copy.id), offset: [dx, dy], nets, ...(onto ? { onto } : {}) };
}

