import { boardPart, boardSpec, carriedElsewhere, samePose, sitePose, storedBoardModule, type BoardSpec } from '../boardModule';
import { boardById, projectBoards } from '../boards';
import { geometryBounds } from '../geometry';
import { quatFromEulerDeg, toVec3, v3 } from '../math';
import { makeLookup, normalizeModule } from '../project';
import { normalizeFeatures, type SolidDerived } from '../solid';
import type { MechPort, ModuleDef, ModuleLookup, PartInstance, Project, Vec3 } from '../types';
import { applyPartCommand } from './parts';
import { defOf, movePart, nextSeqId, partOf, removeParts } from './shared';

/** What the kernel measured of a board's solid, for the PCB it was built from. */
export interface BoardBuilt { boardId: string; source: string; derived: SolidDerived }

/**
 * A circuit board in the robot (brief 181). `board.place` puts a board of the project into the 3D assembly as
 * the module its PCB makes — or, with `replace`, makes a part that was modelled by hand for it that module, where
 * it stands. `board.sync` brings the boards that are in the robot up to their PCBs: the module made again, what
 * stands on a hole moved with the hole, every placed component on its site. Both take `built`, what the kernel
 * measured of the solid; without it the module is stored unmeasured and measured later.
 */
export type BoardRobotCommand =
  | { type: 'board.place'; boardId?: string; assemblyId?: string; name?: string; position?: Vec3; rotation?: Vec3; replace?: string; built?: BoardBuilt[] }
  | { type: 'board.sync'; boardId?: string; built?: BoardBuilt[] };

type Result = Record<string, unknown>;

/** Stores the module a board's PCB makes now. Unchanged when it is the one already kept. */
function store(p: Project, spec: BoardSpec, built: BoardBuilt[] | undefined): { def: ModuleDef; before?: ModuleDef; changed: boolean } {
  const before = storedBoardModule(p, spec.boardId);
  const fresh = built?.find((item) => item.boardId === spec.boardId);
  if (fresh && fresh.source !== spec.source) throw new Error(`Board ${spec.boardId} changed while its solid was being built. Nothing was stored; it is built again.`);
  if (before && before.board!.source === spec.source && (!fresh || before.solid?.derived?.hash === fresh.derived.hash)) return { def: before, before, changed: false };
  const solid = spec.module.solid as { features: unknown };
  // A solid that was measured stays measured while its features are the same.
  const kept = before?.solid?.derived && JSON.stringify(before.solid.features) === JSON.stringify(normalizeFeatures(solid.features)) ? before.solid.derived : undefined;
  const derived = fresh?.derived ?? kept;
  const def = normalizeModule({
    ...spec.module,
    ...(derived ? { specs: { ...(spec.module.specs as object), volume_cm3: Math.round(derived.volume_mm3 / 10) / 100 } } : {}),
    solid: { ...solid, ...(derived ? { derived } : {}) },
    board: { id: spec.boardId, source: spec.source },
  }, 'project');
  const index = before ? p.customModules.indexOf(before) : -1;
  if (index >= 0) p.customModules[index] = def;
  else p.customModules.push(def);
  return { def, before, changed: true };
}

/** A board's module changed under the part that is it: a mate on a port that is gone goes, what stands on a hole follows the hole. */
function rehang(p: Project, user: PartInstance, before: ModuleDef | undefined, def: ModuleDef): { dropped: string[]; moved: string[] } {
  const now = new Map((def.ports ?? []).map((port) => [port.id, port])), old = new Map((before?.ports ?? []).map((port) => [port.id, port]));
  const gone = p.mates.filter((mate) => (mate.a.partId === user.id && !now.has(mate.a.portId)) || (mate.b.partId === user.id && !now.has(mate.b.portId)));
  if (gone.length) p.mates = p.mates.filter((mate) => !gone.includes(mate));
  const moved: string[] = [];
  for (const mate of p.mates) {
    if (mate.a.partId !== user.id || mate.a.portId.startsWith('site_')) continue;
    const from = old.get(mate.a.portId), to = now.get(mate.a.portId)!;
    if (!from) continue;
    const by = v3(to.position).sub(v3(from.position));
    if (by.lengthSq() < 1e-8) continue;
    const child = partOf(p, mate.b.partId);
    movePart(p, child, toVec3(v3(child.position).add(by.applyQuaternion(quatFromEulerDeg(user.rotation)))), child.rotation, true);
    moved.push(child.id);
  }
  return { dropped: gone.map((mate) => mate.id), moved };
}

/** Every component placed on the PCB stands on its site of the board, and is held there when it has a seat to be held by. */
function seat(p: Project, lookup: ModuleLookup, user: PartInstance, spec: BoardSpec): { moved: string[]; mated: string[]; elsewhere: string[] } {
  const moved: string[] = [], mated: string[] = [], elsewhere: string[] = [];
  for (const site of spec.sites) {
    const child = p.parts.find((part) => part.id === site.partId), def = child && lookup(child.moduleId);
    if (!child || !def || child.route) continue;
    // A part somebody mounted on something else, or one the board itself hangs on, is left where it is.
    if (carriedElsewhere(p, user.id, child.id)) { elsewhere.push(child.id); continue; }
    const pose = sitePose(user, site, def);
    if (!samePose(child, pose)) { movePart(p, child, pose.position, pose.rotation, true); moved.push(child.id); }
    if (!def.ports?.some((port) => port.id === 'seat')) continue;
    const index = p.mates.findIndex((mate) => mate.b.partId === child.id), has = p.mates[index];
    if (has && has.a.portId === site.port.id && has.b.portId === 'seat' && has.offset === site.gap && !has.flip && !has.angle && !has.joint) continue;
    const mate = { id: has?.id ?? nextSeqId(p.mates, 'MT'), a: { partId: user.id, portId: site.port.id }, b: { partId: child.id, portId: 'seat' }, offset: site.gap, flip: false, angle: 0 };
    if (has) p.mates[index] = mate;
    else p.mates.push(mate);
    mated.push(child.id);
  }
  return { moved, mated, elsewhere };
}

const near = (a: Vec3, b: Vec3, by: number) => a.every((value, i) => Math.abs(value - b[i]) <= by);

/** A part modelled by hand as this board becomes the board's module where it stands: same part, same place, its mates on the mounting points that are still there. */
function adopt(p: Project, lookup: ModuleLookup, partId: string, def: ModuleDef): { partId: string; dropped: string[] } {
  const old = partOf(p, partId), was = defOf(lookup, old.moduleId);
  if (old.route) throw new Error(`${partId} is a wire, not a board.`);
  if (was.board) throw new Error(`${partId} is already board ${was.board.id} of the robot.`);
  // It has to be this board, modelled in the board's own frame: its box about the origin, lying on z = 0.
  const have = geometryBounds(was.geometry), want = geometryBounds(def.geometry);
  if (!near(have.min, want.min, 0.6) || !near(have.max, want.max, 0.6)) {
    const size = (b: typeof have) => `${b.max.map((value, i) => +(value - b.min[i]).toFixed(2)).join(' × ')} mm from (${b.min.map((value) => +value.toFixed(2)).join(', ')})`;
    throw new Error(`${partId} (${was.name}) is not the shape of this board: it is ${size(have)}, the board is ${size(want)}. Place the board without "replace" and move what is mounted on the old part.`);
  }
  const ports = def.ports ?? [];
  const twin = (port: MechPort | undefined) => port && ports.find((to) => to.kind === port.kind && near(to.position, port.position, 0.01) && v3(to.axis).normalize().dot(v3(port.axis).normalize()) > 0.999);
  const dropped: string[] = [];
  p.mates = p.mates.filter((mate) => {
    for (const end of [mate.a, mate.b]) {
      if (end.partId !== old.id) continue;
      const to = twin(was.ports?.find((port) => port.id === end.portId));
      if (!to) { dropped.push(mate.id); return false; }
      end.portId = to.id;
    }
    return true;
  });
  old.moduleId = def.id;
  if (!p.parts.some((part) => part.moduleId === was.id)) p.customModules = p.customModules.filter((module) => module.id !== was.id);
  return { partId: old.id, dropped };
}

function place(p: Project, cmd: Extract<BoardRobotCommand, { type: 'board.place' }>, library: ModuleLookup): Result {
  const board = boardById(p, cmd.boardId), there = boardPart(p, board.id);
  if (there) throw new Error(`Board ${board.id} is already in the robot as ${there.id}. A board is in the robot once: move that part, or sync the board to bring it up to its PCB.`);
  const spec = boardSpec(p, makeLookup(p, library), board.id);
  const { def } = store(p, spec, cmd.built);
  const lookup = makeLookup(p, library);
  let partId: string, dropped: string[] = [];
  if (cmd.replace !== undefined) ({ partId, dropped } = adopt(p, lookup, cmd.replace, def));
  else partId = applyPartCommand(p, { type: 'part.add', moduleId: def.id, name: cmd.name ?? board.name, ...(cmd.assemblyId ? { assemblyId: cmd.assemblyId } : {}), ...(cmd.position ? { position: cmd.position } : {}), ...(cmd.rotation ? { rotation: cmd.rotation } : {}) }, lookup).id as string;
  const user = partOf(p, partId);
  if (cmd.replace !== undefined && cmd.name) user.name = cmd.name;
  return { boardId: board.id, partId, moduleId: def.id, ports: (def.ports ?? []).map((port) => port.id), dropped, ...seat(p, lookup, user, spec) };
}

function sync(p: Project, cmd: Extract<BoardRobotCommand, { type: 'board.sync' }>, library: ModuleLookup): Result {
  const ids = cmd.boardId !== undefined ? [boardById(p, cmd.boardId).id] : projectBoards(p).map((board) => board.id);
  const boards: Result[] = [];
  for (const id of ids) {
    const user = boardPart(p, id);
    if (!user) {
      if (cmd.boardId !== undefined) throw new Error(`Board ${id} is not in the robot yet: place it there first (place_board_in_robot).`);
      continue;
    }
    const spec = boardSpec(p, makeLookup(p, library), id);
    const stored = store(p, spec, cmd.built);
    const hung = stored.changed ? rehang(p, user, stored.before, stored.def) : { dropped: [], moved: [] };
    const seated = seat(p, makeLookup(p, library), user, spec);
    const moved = [...hung.moved, ...seated.moved];
    boards.push({ boardId: id, partId: user.id, changed: stored.changed || moved.length > 0 || seated.mated.length > 0 || hung.dropped.length > 0, moved, mated: seated.mated, dropped: hung.dropped, elsewhere: seated.elsewhere });
  }
  return { boards, changed: boards.some((board) => board.changed) };
}

export function applyBoardRobotCommand(p: Project, cmd: BoardRobotCommand, library: ModuleLookup): Result {
  return cmd.type === 'board.place' ? place(p, cmd, library) : sync(p, cmd, library);
}

/** A board that is gone takes its part out of the robot; a board's module nobody stands for goes too. */
export function pruneBoardModules(p: Project): void {
  if (!p.customModules.some((def) => def.board)) return;
  const boards = new Set(projectBoards(p).map((board) => board.id));
  const gone = new Set(p.customModules.filter((def) => def.board && !boards.has(def.board.id)).map((def) => def.id));
  if (gone.size) removeParts(p, p.parts.filter((part) => gone.has(part.moduleId)).map((part) => part.id));
  const used = new Set(p.parts.map((part) => part.moduleId));
  p.customModules = p.customModules.filter((def) => !def.board || used.has(def.id));
}
