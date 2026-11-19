import type { Command, CommandOutcome } from '../commands';
import { boardById, boardOfPart } from '../boards';
import { electricalRole } from '../electricalRole';
import { makeLookup } from '../project';
import { canTurn } from '../schematic';
import { placeByConnections } from '../schematicNear';
import { boardSheets, schematicSheetById, schematicSheetOfPart } from '../schematicSheets';
import { SYMBOL_TURNS, type SymbolTurn } from '../symbols';
import type { ModuleLookup, PinRef, Project } from '../types';
import { defOf } from './shared';

/** One part of a written page: a new one by its module, or one the project has by its designator. */
export interface WritePart {
  /** A part the project has: put on this page, or moved there. */
  ref?: string;
  /** A new part: its module id (catalogue, library, standard choice such as "std.r.0603.10k.1pct", or the project's own). */
  module?: string;
  /** What this write calls a new part, so that its pins can be named below as KEY.PIN before it has a designator. */
  key?: string;
  name?: string;
  /** Where its symbol stands, in sheet units; absent, it is placed by what it connects to. */
  at?: { x: number; y: number };
  /** The part it belongs by, when it is placed by its connections: a designator, or a key of this write. */
  near?: string;
  rotation?: SymbolTurn;
  mirror?: boolean;
}

/**
 * A page written in one step (brief 193): what goes, what comes and where, what is connected — as one Undo step. Pins are named
 * "PART.PIN" by designator, or "KEY.PIN" for a part this write adds.
 */
export type SchematicWriteCommand = {
  type: 'schematic.write';
  boardId?: string;
  sheetId?: string;
  remove?: string[];
  parts?: WritePart[];
  nets?: { name?: string; pins: string[] }[];
  noConnect?: string[];
};

export const MAX_WRITE_PARTS = 300;
export const MAX_WRITE_NETS = 600;

type Apply = (project: Project, command: Command, library: ModuleLookup) => CommandOutcome;

/** Parts with more pins are placed first, so that a passive finds the chip it hangs on already there. */
const pinCount = (lookup: ModuleLookup, p: Project, id: string) => lookup(p.parts.find((part) => part.id === id)?.moduleId ?? '')?.pins?.length ?? 0;

export function writeSchematic(project: Project, cmd: SchematicWriteCommand, library: ModuleLookup, apply: Apply): CommandOutcome {
  const parts = cmd.parts ?? [], nets = cmd.nets ?? [];
  if (parts.length > MAX_WRITE_PARTS) throw new Error(`At most ${MAX_WRITE_PARTS} parts in one write.`);
  if (nets.length > MAX_WRITE_NETS) throw new Error(`At most ${MAX_WRITE_NETS} connections in one write.`);
  const boardId = boardById(project, cmd.boardId).id;
  const sheetId = cmd.sheetId ?? boardSheets(project, boardId)[0].id;
  schematicSheetById(project, boardId, sheetId);
  const keys = new Map<string, string>();
  for (const part of parts) {
    if (!part.ref === !part.module) throw new Error('Each part is either { ref } — a part the project has — or { module } — a new one.');
    if (part.key !== undefined) {
      if (!part.module) throw new Error(`key names a new part; ${part.ref} has its designator.`);
      if (!/^[A-Za-z_][\w-]*$/.test(part.key)) throw new Error(`key "${part.key}" is a word of letters, digits, _ and -.`);
      if (keys.has(part.key) || project.parts.some((item) => item.id === part.key)) throw new Error(`key "${part.key}" is used twice, or is a designator of the project.`);
      keys.set(part.key, '');
    }
    if (part.rotation !== undefined && !SYMBOL_TURNS.includes(part.rotation)) throw new Error('rotation is 0, 90, 180 or 270.');
  }
  let p = project;
  const run = (command: Command) => { const out = apply(p, command, library); p = out.project; return out.result; };
  const removed = [...new Set(cmd.remove ?? [])];
  if (removed.length) run({ type: 'part.remove', ids: removed });

  // The parts: new ones added to this page (an actuator or a battery is drawn in its device view, on no board), the project's put here.
  const added: string[] = [], moved: string[] = [], toPlace: string[] = [], turns: { id: string; part: WritePart }[] = [];
  // What was asked of each part, by the designator it has now.
  const asked = new Map<string, WritePart>();
  for (const part of parts) {
    let id: string;
    if (part.module) {
      const def = defOf(makeLookup(p, library), part.module);
      const device = ['actuator', 'battery'].includes(electricalRole(def) ?? '');
      id = String(run({ type: 'part.add', moduleId: part.module, ...(part.name ? { name: part.name } : {}), ...(device ? {} : { boardId, schematicSheetId: sheetId }), ...(part.at && !device ? { schematic: part.at } : {}) }).id);
      added.push(id);
      if (part.key) keys.set(part.key, id);
    } else {
      id = part.ref!;
      if (!p.parts.some((item) => item.id === id)) throw new Error(`${id} is not a part of this project.`);
      const here = schematicSheetOfPart(p, id);
      if (boardOfPart(p, id) !== boardId) run({ type: 'board.assign', partIds: [id], boardId, schematicSheetId: sheetId });
      else if (here?.sheetId !== sheetId) run({ type: 'schematic.sheet.assign', boardId, sheetId, partIds: [id] });
      if (part.at) { run({ type: 'part.update', id, patch: { schematic: { x: part.at.x, y: part.at.y } } }); moved.push(id); }
    }
    asked.set(id, part);
    if (!part.at) toPlace.push(id);
    if (part.rotation !== undefined || part.mirror !== undefined) turns.push({ id, part });
  }

  const pin = (text: string): PinRef => {
    const i = text.lastIndexOf('.');
    if (i <= 0 || i === text.length - 1) throw new Error(`"${text}" is not a pin: name it PART.PIN, or KEY.PIN for a part this write adds.`);
    const owner = text.slice(0, i);
    return { partId: keys.get(owner) || owner, pinId: text.slice(i + 1) };
  };
  const connected: string[] = [];
  for (const net of nets) {
    if (net.pins.length < 1) throw new Error('A connection names its pins.');
    connected.push(String(run({ type: 'net.connect', pins: net.pins.map(pin), ...(net.name ? { name: net.name } : {}) }).net ?? net.name ?? ''));
  }
  if (cmd.noConnect?.length) run({ type: 'schematic.noConnect', pins: cmd.noConnect.map(pin), on: true });

  // Now that everything is connected: each part given no place goes by what it connects to — chips before what hangs on them.
  const placed: Record<string, { x: number; y: number; rotation?: SymbolTurn }> = {};
  const lookup = () => makeLookup(p, library);
  for (const id of [...toPlace].sort((a, b) => pinCount(lookup(), p, b) - pinCount(lookup(), p, a))) {
    const by = asked.get(id)?.near;
    const near = placeByConnections(p, lookup(), id, by ? keys.get(by) || by : undefined);
    if (!near) continue;
    const turn = turns.find((item) => item.id === id)?.part.rotation;
    const rotation = turn ?? (near.rotation !== undefined && canTurn(lookup()(p.parts.find((part) => part.id === id)!.moduleId)) ? near.rotation : undefined);
    run({ type: 'part.update', id, patch: { schematic: { x: near.x, y: near.y, ...(rotation !== undefined ? { rotation } : {}) } } });
    placed[id] = { x: near.x, y: near.y, ...(rotation ? { rotation } : {}) };
  }
  // A turn or a mirror asked of a part that was not placed by its connections.
  for (const { id, part } of turns) {
    if (placed[id] && part.mirror === undefined) continue;
    const at = p.parts.find((item) => item.id === id)?.schematic;
    if (!at) continue;
    run({ type: 'part.update', id, patch: { schematic: { x: at.x, y: at.y, ...(part.rotation !== undefined ? { rotation: part.rotation } : {}), ...(part.mirror !== undefined ? { mirror: part.mirror } : {}) } } });
  }
  return {
    project: p,
    result: {
      boardId, sheetId,
      ...(keys.size ? { keys: Object.fromEntries(keys) } : {}),
      ...(added.length ? { added } : {}), ...(moved.length ? { moved } : {}), ...(removed.length ? { removed } : {}),
      ...(connected.length ? { connected: connected.filter(Boolean) } : {}),
      ...(Object.keys(placed).length ? { placed } : {}),
    },
  };
}
