import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Vector3 } from 'three';
import type { DistanceField } from '@core/distanceField';
import { localCompute, type ComputeApi } from '../compute/ComputeApi';
import { joints, poseAt, restValues } from '@core/joints';
import { poseMatrix, round, toVec3 } from '@core/math';
import { decodeMesh } from '@core/meshCodec';
import { meshField, type MeshField } from '@core/meshField';
import { isRouted, routeWorld, type PoseOf, type RoutedPart } from '@core/routes';
import { moduleFeatures } from '@core/solidShape';
import type { ModuleDef, ModuleLookup, Project, RoutePoint, Vec3 } from '@core/types';
import { settleRoute, wireClash, type Obstacle, type WireConnection, type WireHit } from '@core/wireClash';
import type { Standing } from '@core/wireLay';
import { buildChain, wallsOf, type Barrier, type Chain, type Lie, type Wall } from '@core/wirePhysics';
import { laidWire, wireFacts, wireFrame, wireLine, wireLook, type LaidWire, type WireFacts } from '@core/wires';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';

/** Part of every entry of the mesh index: change it and the index starts afresh. */
const FIELDS = 'occt8/mesh-1/';
/** Taken to a pose, the joints go this far at a time (degrees or mm), in at most this many stages. */
const STAGE = 15;
const MAX_STAGES = 8;
/** Half a cell of the distance grid: how far the solver may be wrong about where a surface is. */
const GRID_ERROR_MM = 0.75;
/** How many answers are kept: the poses a person goes back and forth between, the moments of a motion that was checked. */
const KEPT = 24;
/** And how many single wires, each as it lies for what it depends on. */
const KEPT_WIRES = 800;
/** Solids this near to the box of a wire's ties (plus half of what the wire has to spare) can touch it. */
const NEAR_MM = 20;

/** A solid as the wires need it: its mesh to be measured against exactly, and its distance grid to be pushed out of fast. */
interface Shape {
  mesh: MeshField;
  grid: DistanceField;
}

/**
 * The same numbers in memory a worker thread can read where it lies: a shape is handed to the thread that lays the
 * wires with every job, and must not be copied each time (a grid is hundreds of kilobytes, a robot has dozens).
 */
function inSharedMemory<T extends Float32Array | Uint32Array>(values: T): T {
  const shared = new (values.constructor as new (buffer: SharedArrayBuffer) => T)(new SharedArrayBuffer(values.byteLength));
  shared.set(values);
  return shared;
}

/** A wire ready to be laid: its chain, and where on its parts each tie holds it. */
interface Ready {
  wire: RoutedPart;
  def: ModuleDef;
  laid: LaidWire;
  chain: Chain;
  hold: { partId: string; local: Vector3 }[];
  /** Everything its chain was made from: the same again means the same chain. */
  made: string;
}

/** The wires of one state of the robot, and how each lies in one pose. */
interface Laid {
  wires: Ready[];
  lies: Lie[];
}

/** A wire as the window is given it: its points (flat xyz), and which of them each tie holds, with the part that tie is on. */
export interface WireShape {
  points: number[];
  pins: { at: number; part: string }[];
}

/** What there is to say about one wire as it lies in a pose: its facts, what its ends join, what it runs into and whether it reaches. */
export interface WireReport extends WireFacts {
  id: string;
  name: string;
  module: string;
  /** How much longer it would have to be to reach in this pose; 0 when it reaches. */
  short_mm: number;
  connections: WireConnection[];
  hits: WireHit[];
}

/**
 * The wires of the robot as they really lie (briefs 55–58). A wire is laid along its route
 * as the robot is built; in any pose its ties move with their parts and the wire finds its
 * shape by physics (core/wirePhysics.ts): it keeps its length, hangs where it is slack,
 * lies against the solids instead of going through them, and is too short where it cannot
 * reach. That shape is what the window draws and what is checked against the solids — the
 * kernel's meshes of the parts, where they stand. It is worked out once for a state of the
 * robot and a pose, and kept (brief 69): wires are there to show where they run, not to cost
 * anything while the robot stands still. A roughly laid route can be mended (settle): the
 * geometry of that is in core/wireClash.ts.
 */
export class WireService {
  private shapes_ = new Map<string, Shape>();
  /** Asked once per module definition: a robot has hundreds of parts and a few dozen shapes. */
  private byModule = new WeakMap<ModuleDef, Promise<Shape | null>>();

  /** Which mesh (by its hash) belongs to which shape, kept on disk: a restarted app reads the meshes instead of building every shape again. */
  private known: Record<string, string> = {};
  private readonly indexFile: string;

  /** How the wires lie, and what was found, for a state of the robot and a pose: nothing is worked out twice. */
  private laid = new Map<string, Promise<Laid>>();
  private checked = new Map<string, Promise<WireReport[]>>();
  /** Every wire that was laid, under what its shape depends on (see dependsOn). */
  private lain = new Map<string, Lie>();
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private store: ProjectStore, private solids: SolidService, dataDir: string, private compute: ComputeApi = localCompute) {
    this.indexFile = join(dataDir, 'cache', 'wire-fields.json');
    try {
      if (existsSync(this.indexFile)) this.known = JSON.parse(readFileSync(this.indexFile, 'utf8'));
    } catch {
      this.known = {};
    }
  }

  /** The solid of a module, as something a point can be asked about; built once per shape. */
  private shapeOf(def: ModuleDef): Promise<Shape | null> {
    let known = this.byModule.get(def);
    if (!known) {
      known = this.build(def);
      this.byModule.set(def, known);
    }
    return known;
  }

  private async build(def: ModuleDef): Promise<Shape | null> {
    try {
      // shortcut: the shape is recognised by its feature list alone; change FIELDS when the kernel or its meshing changes, so old entries are ignored.
      const shape = createHash('sha1').update(FIELDS + JSON.stringify(moduleFeatures(def))).digest('hex').slice(0, 24);
      let mesh = this.known[shape] ? await this.solids.mesh(this.known[shape]).catch(() => null) : null;
      let hash = this.known[shape];
      if (!mesh) {
        ({ hash } = (await this.solids.derive(moduleFeatures(def))).derived);
        mesh = await this.solids.mesh(hash);
        if (!mesh) return null;
        this.known[shape] = hash;
        this.remember();
      }
      let made = this.shapes_.get(hash);
      if (!made) {
        const decoded = decodeMesh(mesh);
        const exact = meshField(decoded);
        // The grid takes up to a second for a large part: worked out in a worker thread (brief 154).
        const grid = await this.compute.distanceField(decoded);
        made = {
          mesh: { ...exact, positions: inSharedMemory(exact.positions), indices: inSharedMemory(exact.indices), boxes: inSharedMemory(exact.boxes) },
          grid: { ...grid, data: inSharedMemory(grid.data) },
        };
        if (this.shapes_.size > 400) this.shapes_.clear();
        this.shapes_.set(hash, made);
      }
      return made;
    } catch {
      // A module the kernel cannot build is reported by the interference analysis; here it is simply not an obstacle.
      return null;
    }
  }

  /** Writes the index a moment after the last new entry: the first check of a robot adds dozens in a row. */
  private saving: NodeJS.Timeout | null = null;
  private remember(): void {
    if (this.saving) return;
    this.saving = setTimeout(() => {
      this.saving = null;
      try {
        mkdirSync(dirname(this.indexFile), { recursive: true });
        writeFileSync(this.indexFile, JSON.stringify(this.known));
      } catch {
        /* the index only saves time: without it the shapes are built again */
      }
    }, 500);
    this.saving.unref?.();
  }

  /** Every solid part of the robot where it stands (`poseOf`: in another pose): to be measured against (`obstacles`), and to be pushed out of (`barriers`). */
  private async around(project: Project, lookup: ModuleLookup, poseOf?: PoseOf): Promise<{ obstacles: Obstacle[]; barriers: Barrier[] }> {
    const obstacles: Obstacle[] = [];
    const barriers: Barrier[] = [];
    for (const part of project.parts) {
      const def = lookup(part.moduleId);
      if (part.route || part.visible === false || !def) continue;
      const shape = await this.shapeOf(def);
      if (!shape) continue;
      const pose = poseOf?.(part.id) ?? part;
      obstacles.push({ partId: part.id, name: part.name, field: shape.mesh, position: pose.position, rotation: pose.rotation });
      barriers.push({ partId: part.id, field: shape.grid, position: pose.position, rotation: pose.rotation });
    }
    return { obstacles, barriers };
  }

  /** The wires (or the ones named) ready to be laid: each as a chain made from its line in the pose the robot is built in. */
  private ready(project: Project, lookup: ModuleLookup, only?: string[]): Ready[] {
    const wires = project.parts.filter(isRouted).filter((w) => !only || only.includes(w.id));
    if (!wires.length) return [];
    const frame = wireFrame(project, lookup);
    const byId = new Map(project.parts.map((p) => [p.id, p]));
    return wires.flatMap((wire): Ready[] => {
      const def = lookup(wire.moduleId);
      const laid = def && laidWire(project, lookup, wire, def, frame);
      if (!def || !laid || laid.ties.length < 2 || laid.route_mm < 1) return [];
      const chain = buildChain(laid.line.samples, laid.ties, laid.loose, laid.length_mm, laid.radius, laid.bend);
      const hold = chain.pins.map((point, t) => {
        const on = byId.get(chain.pinParts[t])!;
        const pose = frame.built(on.id) ?? on;
        return { partId: on.id, local: new Vector3(chain.rest[point * 3], chain.rest[point * 3 + 1], chain.rest[point * 3 + 2]).applyMatrix4(poseMatrix(pose.position, pose.rotation).invert()) };
      });
      const made = JSON.stringify([laid.ties.map((tie) => [tie.partId, tie.at.map((n) => round(n, 2))]), laid.length_mm, laid.radius, laid.bend]);
      return [{ wire, def, laid, chain, hold, made }];
    });
  }

  /** Where the ties of a wire are in a pose. */
  private pinsAt(ready: Ready, project: Project, poseOf?: PoseOf): Vec3[] {
    return ready.hold.map(({ partId, local }) => {
      const pose = poseOf?.(partId) ?? project.parts.find((p) => p.id === partId)!;
      return toVec3(local.clone().applyMatrix4(poseMatrix(pose.position, pose.rotation)));
    });
  }

  /**
   * Wires taken to a pose (`target`: every joint by mate id). They are not put there in one
   * go — a wire dropped into a far pose can land on the wrong side of a plate — but taken
   * there: laid as the robot is built, then the joints go to the pose a little at a time and
   * each wire follows from how it lay, as it would if a hand moved the robot. Always from the
   * built pose, so a wire lies the same way in a pose however the robot came to it.
   *
   * Here the stages are only written down — where every solid stands and where every tie is in each — and the
   * laying itself is one job for the compute thread (core/wireLay.ts): the server's own thread does not wait it out (brief 175).
   */
  private async bring(wires: Ready[], project: Project, lookup: ModuleLookup, target: Record<string, number>): Promise<Lie[]> {
    const built = restValues(project);
    const farthest = Math.max(0, ...Object.keys(built).map((id) => Math.abs((target[id] ?? built[id]) - built[id])));
    const count = Math.min(MAX_STAGES, Math.max(1, Math.ceil(farthest / STAGE)));
    const fields: DistanceField[] = [];
    const numbers = new Map<DistanceField, number>();
    const numberOf = (field: DistanceField): number => {
      if (!numbers.has(field)) numbers.set(field, fields.push(field) - 1);
      return numbers.get(field)!;
    };
    const stages: { solids: Standing[]; pins: Vec3[][] }[] = [];
    for (let stage = farthest ? 0 : 1; stage <= count; stage++) {
      const share = farthest ? stage / count : 0;
      const poses = poseAt(project, lookup, Object.fromEntries(Object.keys(built).map((id) => [id, built[id] + ((target[id] ?? built[id]) - built[id]) * share])));
      const poseOf: PoseOf = (id) => poses.get(id);
      const { barriers } = await this.around(project, lookup, poseOf);
      stages.push({
        solids: barriers.map((barrier) => ({ partId: barrier.partId, shape: numberOf(barrier.field), position: barrier.position, rotation: barrier.rotation })),
        pins: wires.map((ready) => this.pinsAt(ready, project, poseOf)),
      });
    }
    return this.compute.layWires({ fields, chains: wires.map((ready) => ready.chain), stages });
  }

  /**
   * What the shape of a wire in a pose depends on: the wire itself, where its ties are, and
   * the solids near it, each where it stands. Nothing else — so a wire is laid once for that,
   * and a change somewhere else in the robot (another leg moved) leaves it as it is.
   */
  private static dependsOn(ready: Ready, pinAt: Vec3[], walls: Wall[]): string {
    const reach = ready.chain.radius + NEAR_MM + (ready.laid.length_mm - ready.laid.route_mm) / 2;
    const lo = [0, 1, 2].map((k) => Math.min(...pinAt.map((p) => p[k])) - reach);
    const hi = [0, 1, 2].map((k) => Math.max(...pinAt.map((p) => p[k])) + reach);
    const near = walls.filter((wall) => !(wall.lo[0] > hi[0] || wall.hi[0] < lo[0] || wall.lo[1] > hi[1] || wall.hi[1] < lo[1] || wall.lo[2] > hi[2] || wall.hi[2] < lo[2]));
    const hash = createHash('sha1').update(ready.made);
    for (const p of pinAt) hash.update(p.map((n) => round(n, 2)).join(','));
    // The grid of a solid is its shape (one per module), its matrix where it stands.
    for (const wall of near) hash.update(`${wall.partId}:${wall.field.size.join('x')}:${wall.toWorld.map((n) => round(n, 3)).join(',')};`);
    return hash.digest('hex');
  }

  /** The wires of the robot, each as it lies in the pose `target`: the ones already laid for what they depend on are taken as they are. */
  private async lay(project: Project, lookup: ModuleLookup, target: Record<string, number>): Promise<Laid> {
    const wires = this.ready(project, lookup);
    if (!wires.length) return { wires, lies: [] };
    const poses = poseAt(project, lookup, target);
    const poseOf: PoseOf = (id) => poses.get(id);
    const walls = wallsOf((await this.around(project, lookup, poseOf)).barriers);
    const keys = wires.map((ready) => WireService.dependsOn(ready, this.pinsAt(ready, project, poseOf), walls));
    const fresh = wires.map((_, w) => w).filter((w) => !this.lain.has(keys[w]));
    if (fresh.length) {
      (await this.bring(fresh.map((w) => wires[w]), project, lookup, target)).forEach((lie, k) => this.lain.set(keys[fresh[k]], lie));
      while (this.lain.size > KEPT_WIRES) this.lain.delete(this.lain.keys().next().value!);
    }
    return { wires, lies: keys.map((key) => this.lain.get(key)!) };
  }

  /**
   * How the wires lie in the pose the robot stands in, or with its joints at `values`:
   * worked out once for a state of the robot and a pose, and kept (brief 69). A robot that
   * stands still costs nothing, and a change that touches neither a wire nor a solid (a net,
   * a line of firmware) is answered from what is there.
   */
  private laidFor(project: Project, lookup: ModuleLookup, target: Record<string, number>, state: string): Promise<Laid> {
    const kept = this.laid.get(state);
    if (kept) {
      // Asked for again: it is the last to be forgotten.
      this.laid.delete(state);
      this.laid.set(state, kept);
      return kept;
    }
    // One at a time: the next may find wires this one has laid.
    const laid = this.turn.then(() => this.lay(project, lookup, target));
    this.turn = laid.catch(() => undefined);
    this.laid.set(state, laid);
    // An answer that failed is not one to keep.
    laid.catch(() => this.laid.delete(state));
    if (this.laid.size > KEPT) this.laid.delete(this.laid.keys().next().value!);
    return laid;
  }

  /** Every joint where the project has it, and where `values` say otherwise. */
  private static target(project: Project, values?: Record<string, number>): Record<string, number> {
    return { ...Object.fromEntries(joints(project).map((m) => [m.id, m.joint.value])), ...values };
  }

  /** Everything the wires and the solids are, and the pose: the same again means the same answer. */
  private static stateOf(project: Project, target: Record<string, number>): string {
    const state = [project.parts.map((p) => [p.id, p.moduleId, p.position, p.rotation, p.visible, p.route, p.length]), project.mates.map((m) => [m.id, m.a, m.b, m.joint]), project.customModules.map((m) => [m.id, m.solid ?? m.geometry, m.specs]), target];
    return createHash('sha1').update(JSON.stringify(state)).digest('hex');
  }

  /**
   * Every wire (or the ones named) as it lies in the pose the robot stands in, or with its
   * joints at `values` (by mate id): against the solids, and whether it reaches.
   */
  async check(project: Project, lookup: ModuleLookup, only?: string[], values?: Record<string, number>): Promise<WireReport[]> {
    const target = WireService.target(project, values);
    const state = WireService.stateOf(project, target);
    let reports = this.checked.get(state);
    if (!reports) {
      reports = this.report(project, lookup, target, state);
      this.checked.set(state, reports);
      reports.catch(() => this.checked.delete(state));
      if (this.checked.size > KEPT) this.checked.delete(this.checked.keys().next().value!);
    }
    return (await reports).filter((r) => !only || only.includes(r.id));
  }

  private async report(project: Project, lookup: ModuleLookup, target: Record<string, number>, state: string): Promise<WireReport[]> {
    const { wires, lies } = await this.laidFor(project, lookup, target, state);
    if (!wires.length) return [];
    const poses = poseAt(project, lookup, target);
    const { obstacles } = await this.around(project, lookup, (id) => poses.get(id));
    const meshes: MeshField[] = [];
    const numbers = new Map<MeshField, number>();
    const numberOf = (mesh: MeshField): number => {
      if (!numbers.has(mesh)) numbers.set(mesh, meshes.push(mesh) - 1);
      return numbers.get(mesh)!;
    };
    // Measured against the meshes in the compute thread, like the laying: it is a tenth of a second for a robot's wires.
    const clashes = await this.compute.clashWires({
      meshes,
      solids: obstacles.map((solid) => ({ partId: solid.partId, name: solid.name, shape: numberOf(solid.field), position: solid.position, rotation: solid.rotation })),
      // The solver works on a grid, so a wire lying against a part may be squeezed into it a little: what counts here is its centre line inside a solid, by more than the grid can be wrong.
      wires: wires.map(({ wire, chain }, w) => ({ points: lies[w].points, length_mm: chain.length_mm, radius: chain.radius, ends: [wire.route[0].partId, wire.route[wire.route.length - 1].partId], skin: chain.radius + GRID_ERROR_MM })),
    });
    const frame = wireFrame(project, lookup);
    return wires.map(({ wire }, w) => ({ id: wire.id, name: wire.name, module: wire.moduleId, ...wireFacts(project, lookup, wire, frame), short_mm: lies[w].stretch_mm, ...clashes[w] }));
  }

  /**
   * How the wires lie, for the window to draw: in the pose the robot stands in, or with its
   * joints at `values`. Per wire its points (flat xyz) and its ties — which point of it each
   * holds, and the part that tie is on — so the window can move the wire along with those
   * parts by itself while a pose is changing, and ask again only when it has come to rest.
   */
  async shapes(values?: Record<string, number>): Promise<{ wires: Record<string, WireShape> }> {
    const { project, lookup } = this.store;
    const target = WireService.target(project, values);
    const { wires, lies } = await this.laidFor(project, lookup, target, WireService.stateOf(project, target));
    return { wires: Object.fromEntries(wires.map(({ wire, chain }, w) => [wire.id, { points: Array.from(lies[w].points, (n) => round(n, 2)), pins: chain.pins.map((at, t) => ({ at, part: chain.pinParts[t] })) }])) };
  }

  /** Where the line a wire was laid along runs through solids: what settling mends. */
  private laidClash(project: Project, lookup: ModuleLookup, wire: RoutedPart, def: ModuleDef, obstacles: Obstacle[]): WireHit[] {
    return wireClash(wireLine(project, lookup, wire, def), wireLook(def).diameter / 2, [wire.route[0].partId, wire.route[wire.route.length - 1].partId], obstacles).hits;
  }

  /**
   * Mends the routes of the named wires (default: every wire whose route runs into
   * something): each is tied down clear of the solids its laid line runs through, as one
   * change to its route. Returns what was done and what is left.
   */
  async settle(only: string[] | undefined, origin: string): Promise<{ id: string; name: string; added: number; moved: number; left: WireHit[] }[]> {
    const done: { id: string; name: string; added: number; moved: number; left: WireHit[] }[] = [];
    const ids = this.store.project.parts.filter(isRouted).filter((w) => !only || only.includes(w.id)).map((w) => w.id);
    for (const id of ids) {
      // Each wire is settled against the project as it is now: the one before may just have been changed.
      const { project, lookup } = this.store;
      const wire = project.parts.find((p) => p.id === id);
      const def = wire && lookup(wire.moduleId);
      if (!wire || !def || !isRouted(wire)) continue;
      const { obstacles } = await this.around(project, lookup);
      if (!this.laidClash(project, lookup, wire, def, obstacles).length) continue;
      const look = wireLook(def);
      const worldOf = (route: RoutePoint[]) => routeWorld(project, lookup, { ...wire, route });
      const settled = settleRoute(wire.route, worldOf, look.bend, look.diameter / 2, obstacles);
      if (settled.added || settled.moved) this.store.dispatch({ type: 'wire.route', id, route: settled.route }, origin);
      done.push({ id, name: wire.name, added: settled.added, moved: settled.moved, left: settled.left });
    }
    return done;
  }
}
