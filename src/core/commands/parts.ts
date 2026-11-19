import { whyHeld } from '../constraints';
import { boardById, boardOfPart } from '../boards';
import { boundsOverlap, geometryBounds, partWorldBounds, unionBounds } from '../geometry';
import { isFiniteVec3, poseMatrix, round, roundVec } from '../math';
import { defaultFirmware } from '../pinmap';
import { checkedRoute } from '../routes';
import { canMirror, canTurn, nextSchematicSlot, schematicSlotNear } from '../schematic';
import { SYMBOL_TURNS, type SymbolTurn } from '../symbols';
import { touchesNothing } from '../schematicConnect';
import { projectForSchematicSheet, schematicSheetById, schematicSheetOfPart } from '../schematicSheets';
import { CATEGORY_REF_PREFIX, type Bounds, type ModuleDef, type ModuleLookup, type PartInstance, type Project, type RoutePoint, type Vec3 } from '../types';
import { checkedLength } from '../wires';
import { assemblyOf } from './assemblies';
import { attachedParts, defOf, movePart, nextPartId, partOf, removeParts } from './shared';

/** Commands on single parts: place, change, delete, copy. */
export type PartCommand =
  /** `route` makes the part a wire that runs through those places (core/routes.ts): it then has no position and no sub-assembly of its own, and may be given its `length` (mm). */
  /** `schematic` is where its symbol stands on its sheet (brief 166): there, or the nearest place there where it covers and touches nothing. */
  | { type: 'part.add'; moduleId: string; name?: string; position?: Vec3; rotation?: Vec3; assemblyId?: string; boardId?: string; schematicSheetId?: string; schematic?: { x: number; y: number }; route?: RoutePoint[]; length?: number }
  | {
      type: 'part.update';
      id: string;
      patch: { name?: string; position?: Vec3; rotation?: Vec3; schematic?: { x: number; y: number; rotation?: number; mirror?: boolean }; visible?: boolean; locked?: boolean };
      /** Parts mated onto this one always move with it; `false` is refused when there are any. */
      moveAttached?: boolean;
    }
  | { type: 'part.remove'; ids: string[] }
  | { type: 'part.duplicate'; id: string }
  /** Several parts copied together, as one step: the copies keep where they stand to each other, beside the originals. */
  | { type: 'part.duplicate'; ids: string[] };

type Result = Record<string, unknown>;

/** A clear spot on the ground plane near the origin, with the part resting on z = 0. */
function freeSpot(p: Project, lookup: ModuleLookup, def: ModuleDef, rotation: Vec3): Vec3 {
  const local = geometryBounds(def.geometry, poseMatrix([0, 0, 0], rotation));
  const cx = (local.min[0] + local.max[0]) / 2;
  const cy = (local.min[1] + local.max[1]) / 2;
  const occupied: Bounds[] = [];
  for (const part of p.parts) {
    const d = lookup(part.moduleId);
    if (d) occupied.push(partWorldBounds(d, part));
  }
  const gap = 10;
  const step = 20;
  const fits = (x: number, y: number): boolean => {
    const b: Bounds = {
      min: [local.min[0] + x - gap, local.min[1] + y - gap, -1e6],
      max: [local.max[0] + x + gap, local.max[1] + y + gap, 1e6],
    };
    return !occupied.some((o) => boundsOverlap(b, o));
  };
  for (let r = 0; r <= 80; r++) {
    for (let iy = -r; iy <= r; iy++) {
      for (let ix = -r; ix <= r; ix++) {
        if (Math.max(Math.abs(ix), Math.abs(iy)) !== r) continue;
        const x = ix * step - cx;
        const y = -iy * step - cy;
        if (fits(x, y)) return roundVec([x, y, -local.min[2]]);
      }
    }
  }
  return roundVec([-cx, -cy, -local.min[2]]);
}

/**
 * The turn a symbol has after a move, as it is stored: nothing for upright. `asked` is what the command says —
 * refused when it is no quarter turn, or the symbol cannot turn — and without it the symbol keeps the turn it has.
 */
export function turnOf(asked: unknown, part: PartInstance, def: ModuleDef): { rotation?: SymbolTurn } {
  // A stored turn the symbol can no longer have (its module was redefined) is dropped, never an error on a move.
  if (asked === undefined) return part.schematic?.rotation && canTurn(def) ? { rotation: part.schematic.rotation } : {};
  if (asked === 0) return {};
  if (!SYMBOL_TURNS.includes(asked as SymbolTurn)) throw new Error('A symbol turns in quarter turns: rotation is 0, 90, 180 or 270.');
  if (!canTurn(def)) throw new Error(`${part.id} cannot be turned on the sheet: only a two-terminal symbol — a resistor, a capacitor, an inductor — turns.`);
  return { rotation: asked as SymbolTurn };
}

/** Whether a symbol stands mirrored after a move: as it stood when nothing is asked, else as asked — where it can be. */
export function mirrorOf(asked: unknown, part: PartInstance, def: ModuleDef): { mirror?: true } {
  if (asked === undefined) return part.schematic?.mirror && canMirror(def) ? { mirror: true } : {};
  if (typeof asked !== 'boolean') throw new Error('mirror is true (flipped left for right) or false.');
  if (!asked) return {};
  if (!canMirror(def)) throw new Error(`${part.id} cannot be mirrored on the sheet: a motor's or a battery's drawing keeps its side.`);
  return { mirror: true };
}

/** What a symbol keeps when it is placed again: its no-connect flags. */
export const keptMarks = (part: PartInstance): { noConnect?: string[]; units?: Record<string, { dx: number; dy: number }> } => ({
  ...(part.schematic?.noConnect?.length ? { noConnect: part.schematic.noConnect } : {}),
  // Where its sub-components stand from the first (brief 166, S3g) moves with it.
  ...(part.schematic?.units ? { units: part.schematic.units } : {}),
});

/** Where a new symbol goes on its sheet: the next free place where none of its pins rests on a pin or a wire (brief 136). */
function symbolPlace(sheet: Project, lookup: ModuleLookup, part: PartInstance, def: ModuleDef): { x: number; y: number } {
  return nextSchematicSlot(sheet, lookup, def, touchesNothing(sheet, lookup, part, def));
}

/** Where a new symbol goes when somebody pointed at a place: there, or the nearest free place around it, else the next free place. */
export function symbolPlaceNear(sheet: Project, lookup: ModuleLookup, part: PartInstance, def: ModuleDef, at: { x: number; y: number }): { x: number; y: number } {
  if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y) || Math.abs(at.x) > 1e5 || Math.abs(at.y) > 1e5) throw new Error('schematic is { x, y }: finite sheet coordinates within ±100000.');
  return schematicSlotNear(sheet, lookup, def, at, touchesNothing(sheet, lookup, part, def)) ?? symbolPlace(sheet, lookup, part, def);
}

function add(p: Project, cmd: Extract<PartCommand, { type: 'part.add' }>, lookup: ModuleLookup): Result {
  const def = defOf(lookup, cmd.moduleId);
  if (def.board && p.parts.some((part) => part.moduleId === def.id)) throw new Error(`Board ${def.board.id} is already in the robot. A board is in the robot once.`);
  if (cmd.boardId !== undefined) {
    boardById(p, cmd.boardId);
    if (!def.pins?.length) throw new Error('Only a part with electrical pins can be added to a board sheet.');
  }
  if (cmd.schematicSheetId !== undefined) {
    if (!cmd.boardId) throw new Error('schematicSheetId requires a physical boardId.');
    schematicSheetById(p, cmd.boardId, cmd.schematicSheetId);
  }
  if (cmd.position !== undefined && !isFiniteVec3(cmd.position)) throw new Error('position must be [x, y, z] in mm.');
  if (cmd.rotation !== undefined && !isFiniteVec3(cmd.rotation)) throw new Error('rotation must be [rx, ry, rz] in degrees.');
  const rotation: Vec3 = cmd.rotation ?? [0, 0, 0];
  if (cmd.assemblyId !== undefined) assemblyOf(p, cmd.assemblyId);
  const route = cmd.route === undefined ? undefined : checkedRoute(p, lookup, def, cmd.route);
  if (cmd.length !== undefined && !route) throw new Error('Only a wire has a length: give it a route too.');
  const id = nextPartId(p, def.refPrefix ?? CATEGORY_REF_PREFIX[def.category]);
  const part: PartInstance = {
    id,
    moduleId: def.id,
    name: cmd.name?.trim() || def.name,
    ...(cmd.assemblyId && !route ? { assemblyId: cmd.assemblyId } : {}),
    ...(cmd.boardId !== undefined ? { boardId: cmd.boardId } : {}),
    ...(cmd.schematicSheetId !== undefined ? { schematicSheetId: cmd.schematicSheetId } : {}),
    position: route ? [0, 0, 0] : cmd.position ? roundVec(cmd.position) : freeSpot(p, lookup, def, rotation),
    rotation: roundVec(rotation),
    ...(route ? { route } : {}),
    ...(route && cmd.length !== undefined ? { length: checkedLength(cmd.length) } : {}),
  };
  if (cmd.schematic !== undefined && !def.pins?.length) throw new Error(`${def.name} has no electrical pins, so no symbol on a schematic sheet.`);
  if (def.pins?.length) {
    const sheet = cmd.boardId === undefined ? p : projectForSchematicSheet(p, cmd.boardId, cmd.schematicSheetId);
    part.schematic = cmd.schematic !== undefined ? symbolPlaceNear(sheet, lookup, part, def, cmd.schematic) : symbolPlace(sheet, lookup, part, def);
  }
  p.parts.push(part);
  if (def.programmable) {
    const file = defaultFirmware(part, def);
    p.firmware.push({ partId: id, ...file });
  }
  return { id, moduleId: def.id, position: part.position, rotation: part.rotation };
}

function update(p: Project, cmd: Extract<PartCommand, { type: 'part.update' }>, lookup: ModuleLookup): Result {
  const part = partOf(p, cmd.id);
  const { patch } = cmd;
  if (patch.name !== undefined) {
    if (!patch.name.trim()) throw new Error('Part name cannot be empty.');
    part.name = patch.name.trim();
  }
  if (patch.position !== undefined && !isFiniteVec3(patch.position)) throw new Error('position must be [x, y, z] in mm.');
  if (patch.rotation !== undefined && !isFiniteVec3(patch.rotation)) throw new Error('rotation must be [rx, ry, rz] in degrees.');
  if (patch.position !== undefined || patch.rotation !== undefined) {
    if (part.route) throw new Error(`${part.id} is a wire: it has no position of its own. Change the places it runs through (wire.route) instead.`);
    // Mates hold: a mounted part moves with what it is mounted on, and what is mounted on it moves with it.
    const held = whyHeld(p, part.id);
    if (held) throw new Error(held);
    if (cmd.moveAttached === false && attachedParts(p, part.id).length) {
      throw new Error(`${part.id} has parts mated onto it (${attachedParts(p, part.id).slice(0, 6).join(', ')}…); they move with it. Remove their mates first to leave them behind.`);
    }
    movePart(p, part, patch.position ?? part.position, patch.rotation ?? part.rotation, true);
  }
  if (patch.schematic !== undefined) {
    if (!patch.schematic || !Number.isFinite(patch.schematic.x) || !Number.isFinite(patch.schematic.y)) throw new Error('schematic must contain finite x and y sheet coordinates.');
    const x = round(patch.schematic.x, 1), y = round(patch.schematic.y, 1);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('schematic coordinates are too large to store as finite values.');
    const def = defOf(lookup, part.moduleId);
    part.schematic = { x, y, ...turnOf(patch.schematic.rotation, part, def), ...mirrorOf(patch.schematic.mirror, part, def), ...keptMarks(part) };
  }
  if (patch.visible !== undefined) part.visible = patch.visible;
  if (patch.locked !== undefined) part.locked = patch.locked;
  return { id: part.id, position: part.position, rotation: part.rotation };
}

function remove(p: Project, cmd: Extract<PartCommand, { type: 'part.remove' }>): Result {
  if (!cmd.ids.length) throw new Error('No part ids given.');
  for (const id of cmd.ids) partOf(p, id);
  removeParts(p, cmd.ids);
  return { removed: cmd.ids };
}

function duplicate(p: Project, cmd: Extract<PartCommand, { type: 'part.duplicate' }>, lookup: ModuleLookup): Result {
  if ('id' in cmd) {
    const src = partOf(p, cmd.id);
    const def = defOf(lookup, src.moduleId);
    const b = partWorldBounds(def, src);
    const copy = copyOf(p, lookup, src, def, b.max[0] - b.min[0] + 10);
    return { id: copy.id, position: copy.position };
  }
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('No part ids given.');
  if (new Set(cmd.ids).size !== cmd.ids.length) throw new Error('A part is named twice.');
  const sources = cmd.ids.map((id) => partOf(p, id));
  const defs = sources.map((src) => defOf(lookup, src.moduleId));
  // All of them move by the width of the whole set, so the copies stand to each other as the originals do.
  const b = unionBounds(sources.flatMap((src, i) => (src.route ? [] : [partWorldBounds(defs[i], src)])));
  const shift = b ? b.max[0] - b.min[0] + 10 : 0;
  const ids = sources.map((src, i) => copyOf(p, lookup, src, defs[i], shift).id);
  return { ids, translate: roundVec([shift, 0, 0]) };
}

/** A copy of one part, `shift` mm further along X (a wire keeps its route), added to the project. */
/**
 * A copy of one part, `shift` mm further along X (a wire keeps its route), added to the project. `onto` puts it on
 * another board's sheet, `place` its symbol where it says (the next free place on its sheet when absent).
 */
export function copyOf(p: Project, lookup: ModuleLookup, src: PartInstance, def: ModuleDef, shift: number, onto?: { boardId: string; sheetId: string }, place?: { x: number; y: number }): PartInstance {
  if (def.board) throw new Error(`${src.id} is board ${def.board.id}, which is in the robot once: it cannot be copied. A second board is a board of its own (create_board).`);
  const id = nextPartId(p, def.refPrefix ?? CATEGORY_REF_PREFIX[def.category]);
  const boardId = onto?.boardId ?? boardOfPart(p, src.id);
  const sheet = onto ?? schematicSheetOfPart(p, src.id);
  const copy: PartInstance = {
    id,
    moduleId: src.moduleId,
    name: src.name,
    ...(src.assemblyId ? { assemblyId: src.assemblyId } : {}),
    ...(boardId ? { boardId } : {}),
    ...(sheet ? { schematicSheetId: sheet.sheetId } : {}),
    position: src.route ? src.position : roundVec([src.position[0] + shift, src.position[1], src.position[2]]),
    rotation: src.rotation,
    // A copied wire starts on the same route; lay it where it belongs with wire.route.
    ...(src.route ? { route: structuredClone(src.route) } : {}),
    ...(src.length !== undefined ? { length: src.length } : {}),
  };
  // A copy stands as its original stands: turned and mirrored the same way (its flags are the original's own).
  const turn = { ...(src.schematic?.rotation ? { rotation: src.schematic.rotation } : {}), ...(src.schematic?.mirror ? { mirror: true as const } : {}), ...(src.schematic?.units ? { units: structuredClone(src.schematic.units) } : {}) };
  if (def.pins?.length) { copy.schematic = { x: 0, y: 0, ...turn }; copy.schematic = { ...(place ?? symbolPlace(sheet ? projectForSchematicSheet(p, sheet.boardId, sheet.sheetId) : p, lookup, copy, def)), ...turn }; }
  p.parts.push(copy);
  if (def.programmable) p.firmware.push({ partId: id, ...defaultFirmware(copy, def) });
  return copy;
}

export function applyPartCommand(p: Project, cmd: PartCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'part.add':
      return add(p, cmd, lookup);
    case 'part.update':
      return update(p, cmd, lookup);
    case 'part.remove':
      return remove(p, cmd);
    case 'part.duplicate':
      return duplicate(p, cmd, lookup);
  }
}
