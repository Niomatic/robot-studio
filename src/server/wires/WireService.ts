import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Vector3 } from 'three';
import type { DistanceField } from '@core/distanceField';
import { localCompute, type ComputeApi } from '../compute/ComputeApi';
import { joints, kinematics, poseAt, restValues, type Kinematics } from '@core/joints';
import { poseMatrix, round, toVec3 } from '@core/math';
import { decodeMesh } from '@core/meshCodec';
import { meshField, type MeshField } from '@core/meshField';
import { isRouted, routeWorld, type PoseOf, type RoutedPart } from '@core/routes';
import { moduleFeatures } from '@core/solidShape';
import type { ModuleDef, ModuleLookup, Project, RoutePoint, Vec3 } from '@core/types';
import { settleRoute, wireClash, type Obstacle, type WireClash, type WireConnection, type WireHit } from '@core/wireClash';
import type { Standing } from '@core/wireLay';
import { buildChain, wallsOf, type Barrier, type Chain, type Lie, type Wall } from '@core/wirePhysics';
import { laidWire, wireFacts, wireFrame, wireLine, wireLook, type LaidWire, type WireFacts } from '@core/wires';
import { JobAborted, Jobs } from '../jobs/Jobs';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';
import { RANK, WireQueue, type Rank } from './WireQueue';

/** Part of every entry of the mesh index: change it and the index starts afresh. */
const FIELDS = 'occt8/mesh-1/';
/** Taken to a pose, the joints go this far at a time (degrees or mm), in at most this many stages. */
const STAGE = 15;
const MAX_STAGES = 8;
/** Half a cell of the distance grid: how far the solver may be wrong about where a surface is. */
const GRID_ERROR_MM = 0.75;
/** How many states of the robot stay ready, their wires named: the poses a person goes back and forth between, the moments of a motion that was checked. */
const KEPT = 24;
/** Single wires kept, each as it lies for what it depends on: at least this many, and four poses' worth of a robot that has more. */
const KEPT_WIRES = 2000;
/** Solids this near to the box of a wire's ties (plus half of what the wire has to spare) can touch it. */
const NEAR_MM = 20;
/** Points of wire handed to a compute thread at a time: half a second to a second of laying (a millisecond a point, measured on wires of 30 to 760 points). */
const PORTION_POINTS = 700;
/** Work on the server's own thread that grows with the robot gives the thread back after this long (section 5e). */
const HOLD_MS = 8;
/** Points of wire in one answer to a window: writing more than that out as text holds the server's thread too long; the window asks again for the rest. */
const ANSWER_POINTS = 40_000;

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

/** Called between the pieces of a long piece of work: when the thread has been held for a while, whatever else is waiting for it goes first. */
function breather(): () => Promise<void> | void {
  let since = performance.now();
  return () => {
    if (performance.now() - since < HOLD_MS) return;
    return new Promise<void>((resolve) => setImmediate(() => {
      since = performance.now();
      resolve();
    }));
  };
}

/** The last answers, by name: one that is asked for again is the last to be forgotten. */
class Kept<V> {
  private map = new Map<string, V>();
  room: number;

  constructor(room: number) {
    this.room = room;
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  get(key: string): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  set(key: string, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.room) this.map.delete(this.map.keys().next().value!);
  }

  delete(key: string): void {
    this.map.delete(key);
  }
}

/** A wire ready to be laid: its chain, and where on its parts each tie holds it. */
interface Ready {
  wire: RoutedPart;
  def: ModuleDef;
  laid: LaidWire;
  facts: WireFacts;
  chain: Chain;
  hold: { partId: string; local: Vector3 }[];
  /** Everything its chain was made from: the same again means the same chain. */
  made: string;
}

/**
 * A state of the robot in a pose, made ready once: its wires, and for each the name of what its shape depends on
 * there (dependsOn). Under that name a wire is laid, measured against the solids, and kept.
 */
interface Plan {
  project: Project;
  lookup: ModuleLookup;
  kin: Kinematics;
  target: Record<string, number>;
  wires: Ready[];
  keys: string[];
  /** The solids where they stand in this pose, to be measured against; their meshes told once, each solid by the number of its mesh. */
  meshes: MeshField[];
  solids: (Standing & { name: string })[];
}

/** The poses the wires of a plan are taken through, on the way from how the robot is built to the pose of the plan. */
interface Stages {
  fields: DistanceField[];
  steps: { solids: Standing[]; poseOf: PoseOf }[];
}

/** A wire as the window is given it: the name of what its shape depends on, its points (flat xyz), and which of them a part holds, with that part (`loosely`: only drawn to its place there). */
export interface WireShape {
  key: string;
  points: number[];
  pins: { at: number; part: string; loosely?: true }[];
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

/** A queue as the window is told about it. */
type Busy = Pick<WireQueue<Plan, unknown>, 'busy' | 'progress' | 'tick'>;

/** Who is asking for a check, when it is somebody who asks again and again (the design check after every change). */
export interface CheckFor {
  /** Its questions take each other's place: the wires only an earlier one of them wanted are dropped. Without it, the question is one of its own and waits to its end. */
  asker?: string;
  /** Turns true when the answer is no longer wanted: the check stops waiting and lets its wires go. */
  isStale?: () => boolean;
}

/**
 * The wires of the robot as they really lie (briefs 55–58). A wire is laid along its route
 * as the robot is built; in any pose its ties move with their parts and the wire finds its
 * shape by physics (core/wirePhysics.ts): it keeps its length, hangs where it is slack,
 * lies against the solids instead of going through them, and is too short where it cannot
 * reach. That shape is what the window draws and what is checked against the solids — the
 * kernel's meshes of the parts, where they stand.
 *
 * A wire is laid once for what its shape depends on, and kept (brief 69): wires are there
 * to show where they run, not to cost anything while the robot stands still. Laying is
 * never one job for a whole robot — hundreds of long wires take minutes of a thread — but a
 * queue of wires (WireQueue.ts): a portion of about a second at a time on the compute
 * threads, a wire asked for by name first, each kept the moment it is laid. So the window
 * is given the wires that are laid so far and asks again for the rest, one wire's check
 * does not wait for all the others, and the server's own thread only names the wires and
 * hands them over. A roughly laid route can be mended (settle): the geometry of that is in
 * core/wireClash.ts.
 */
export class WireService {
  private shapes_ = new Map<string, Shape>();
  /** Asked once per module definition: a robot has hundreds of parts and a few dozen shapes. */
  private byModule = new WeakMap<ModuleDef, Promise<Shape | null>>();

  /** Which mesh (by its hash) belongs to which shape, kept on disk: a restarted app reads the meshes instead of building every shape again. */
  private known: Record<string, string> = {};
  private readonly indexFile: string;

  /** The states of the robot that were asked about, each made ready once. */
  private plans = new Map<string, Promise<Plan>>();
  /** The wires of the robot as it is built, ready to be laid: the same for every pose of it. */
  private readied: { parts: unknown; mates: unknown; modules: unknown; catalog: number; mark: string; kin: Kinematics; wires?: Promise<Ready[]> } | null = null;
  /** The stages of the plans whose wires are being laid now. */
  private staged = new Map<Plan, Promise<Stages>>();
  /** Every wire that was laid, and what it runs into, under what its shape depends on (see dependsOn). */
  private lain = new Kept<Lie>(KEPT_WIRES);
  private clashed = new Kept<WireClash>(KEPT_WIRES);
  private laying: WireQueue<Plan, Lie>;
  private clashing: WireQueue<Plan, WireClash>;
  private shown = new Set<Busy>();
  private asks = 0;

  constructor(private store: ProjectStore, private solids: SolidService, dataDir: string, private compute: ComputeApi = localCompute, private jobs = new Jobs()) {
    this.indexFile = join(dataDir, 'cache', 'wire-fields.json');
    try {
      if (existsSync(this.indexFile)) this.known = JSON.parse(readFileSync(this.indexFile, 'utf8'));
    } catch {
      this.known = {};
    }
    const lanes = compute.lanes ?? 1;
    this.laying = new WireQueue({ lanes, portion: PORTION_POINTS, work: (plan, indices, urgent) => this.lay(plan, indices, urgent), done: (key, lie) => this.lain.set(key, lie) });
    this.clashing = new WireQueue({ lanes, portion: PORTION_POINTS, work: (plan, indices, urgent) => this.clash(plan, indices, urgent), done: (key, clash) => this.clashed.set(key, clash) });
  }

  /** The solid of a module, as something a point can be asked about; built once per shape. */
  private shapeOf(def: ModuleDef): Promise<Shape | null> {
    let known = this.byModule.get(def);
    if (!known) {
      known = this.build(def);
      this.byModule.set(def, known);
      // A grid that could not be made this time (its thread was lost) is asked for again by the next question.
      known.catch(() => this.byModule.delete(def));
    }
    return known;
  }

  /** The kernel's mesh of a module's solid, by its hash. */
  private async meshOf(def: ModuleDef): Promise<{ hash: string; mesh: Uint8Array } | null> {
    try {
      // shortcut: the shape is recognised by its feature list alone; change FIELDS when the kernel or its meshing changes, so old entries are ignored.
      const shape = createHash('sha1').update(FIELDS + JSON.stringify(moduleFeatures(def))).digest('hex').slice(0, 24);
      const known = this.known[shape] ? await this.solids.mesh(this.known[shape]).catch(() => null) : null;
      if (known) return { hash: this.known[shape], mesh: known };
      const { hash } = (await this.solids.derive(moduleFeatures(def))).derived;
      const mesh = await this.solids.mesh(hash);
      if (!mesh) return null;
      this.known[shape] = hash;
      this.remember();
      return { hash, mesh };
    } catch {
      // A module the kernel cannot build is reported by the interference analysis; here it is simply not an obstacle.
      return null;
    }
  }

  private async build(def: ModuleDef): Promise<Shape | null> {
    const found = await this.meshOf(def);
    if (!found) return null;
    const { hash, mesh } = found;
    let made = this.shapes_.get(hash);
    if (!made) {
      let decoded: ReturnType<typeof decodeMesh>;
      try {
        decoded = decodeMesh(mesh);
      } catch (e) {
        // Said, not swallowed: a solid whose mesh cannot be read is one no wire is kept out of.
        console.error(`[robot-studio] wires: the mesh of ${def.name} (${hash}) cannot be read — ${(e as Error).message} That solid is not an obstacle to the wires.`);
        return null;
      }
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
  private async around(project: Project, lookup: ModuleLookup, poseOf?: PoseOf, breathe: () => Promise<void> | void = () => undefined): Promise<{ obstacles: Obstacle[]; barriers: Barrier[] }> {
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
      await breathe();
    }
    return { obstacles, barriers };
  }

  /** What is the same for every pose of the robot as it is: a mark of its parts, mates and made modules, and what each joint carries. */
  private robot(project: Project): NonNullable<WireService['readied']> {
    const at = this.readied;
    if (at && at.parts === project.parts && at.mates === project.mates && at.modules === project.customModules && at.catalog === this.store.catalogVersion) return at;
    // Commands replace only what they change: the same lists are the same robot.
    const state = [project.parts.map((p) => [p.id, p.moduleId, p.position, p.rotation, p.visible, p.route, p.length]), project.mates.map((m) => [m.id, m.a, m.b, m.joint]), project.customModules.map((m) => [m.id, m.solid ?? m.geometry, m.specs])];
    return (this.readied = { parts: project.parts, mates: project.mates, modules: project.customModules, catalog: this.store.catalogVersion, mark: createHash('sha1').update(JSON.stringify(state)).digest('hex'), kin: kinematics(project) });
  }

  /** The wires ready to be laid: each as a chain made from its line in the pose the robot is built in. Made once for a robot, whatever pose is asked about. */
  private ready(project: Project, lookup: ModuleLookup): Promise<Ready[]> {
    const robot = this.robot(project);
    if (!robot.wires) {
      const wires = (robot.wires = this.makeReady(project, lookup, robot.kin));
      // Not kept when it failed: the next question tries again.
      wires.catch(() => {
        if (robot.wires === wires) robot.wires = undefined;
      });
    }
    return robot.wires;
  }

  private async makeReady(project: Project, lookup: ModuleLookup, kin: Kinematics): Promise<Ready[]> {
    const wires = project.parts.filter(isRouted);
    if (!wires.length) return [];
    const breathe = breather();
    const frame = wireFrame(project, lookup, kin);
    const ready: Ready[] = [];
    for (const wire of wires) {
      await breathe();
      const def = lookup(wire.moduleId);
      const laid = def && laidWire(project, lookup, wire, def, frame);
      if (!def || !laid || laid.ties.length < 2 || laid.route_mm < 1) continue;
      const chain = buildChain(laid.line.samples, laid.ties, laid.loose, laid.length_mm, laid.radius, laid.bend);
      const hold = chain.pins.map((point, t) => {
        const on = kin.parts.get(chain.pinParts[t])!;
        const pose = frame.built(on.id) ?? on;
        return { partId: on.id, local: new Vector3(chain.rest[point * 3], chain.rest[point * 3 + 1], chain.rest[point * 3 + 2]).applyMatrix4(poseMatrix(pose.position, pose.rotation).invert()) };
      });
      const made = JSON.stringify([laid.ties.map((tie) => [tie.partId, tie.at.map((n) => round(n, 2))]), laid.length_mm, laid.radius, laid.bend]);
      ready.push({ wire, def, laid, facts: wireFacts(project, lookup, wire, frame, laid), chain, hold, made });
    }
    return ready;
  }

  /** Where the ties of a wire are in a pose. */
  private static pinsAt(ready: Ready, poseOf: PoseOf): Vec3[] {
    return ready.hold.map(({ partId, local }) => {
      const pose = poseOf(partId)!;
      return toVec3(local.clone().applyMatrix4(poseMatrix(pose.position, pose.rotation)));
    });
  }

  /**
   * What the shape of a wire in a pose depends on: the wire itself, where its ties are, and
   * the solids near it, each where it stands (`marks`: what each wall adds to the name). Nothing
   * else — so a wire is laid once for that, and a change somewhere else in the robot (another
   * leg moved) leaves it as it is.
   */
  private static dependsOn(ready: Ready, pinAt: Vec3[], walls: Wall[], marks: string[]): string {
    const reach = ready.chain.radius + NEAR_MM + (ready.laid.length_mm - ready.laid.route_mm) / 2;
    const lo = [0, 1, 2].map((k) => Math.min(...pinAt.map((p) => p[k])) - reach);
    const hi = [0, 1, 2].map((k) => Math.max(...pinAt.map((p) => p[k])) + reach);
    const hash = createHash('sha1').update(ready.made);
    for (const p of pinAt) hash.update(p.map((n) => round(n, 2)).join(','));
    walls.forEach((wall, w) => {
      if (!(wall.lo[0] > hi[0] || wall.hi[0] < lo[0] || wall.lo[1] > hi[1] || wall.hi[1] < lo[1] || wall.lo[2] > hi[2] || wall.hi[2] < lo[2])) hash.update(marks[w]);
    });
    return hash.digest('hex');
  }

  /** Every joint where the project has it, and where `values` say otherwise. */
  private static target(project: Project, values?: Record<string, number>): Record<string, number> {
    return { ...Object.fromEntries(joints(project).map((m) => [m.id, m.joint.value])), ...values };
  }

  /**
   * The robot in a pose, made ready: worked out once for a state of the robot and a pose, and kept (brief 69). A
   * robot that stands still costs nothing, and a change that touches neither a wire nor a solid (a net, a line of
   * firmware) is answered from what is there.
   */
  private planFor(project: Project, lookup: ModuleLookup, target: Record<string, number>): Promise<Plan> {
    const state = createHash('sha1').update(this.robot(project).mark).update(JSON.stringify(target)).digest('hex');
    const kept = this.plans.get(state);
    if (kept) {
      // Asked for again: it is the last to be forgotten.
      this.plans.delete(state);
      this.plans.set(state, kept);
      return kept;
    }
    const plan = this.plan(project, lookup, target);
    this.plans.set(state, plan);
    // An answer that failed is not one to keep.
    plan.catch(() => this.plans.delete(state));
    if (this.plans.size > KEPT) this.plans.delete(this.plans.keys().next().value!);
    return plan;
  }

  private async plan(project: Project, lookup: ModuleLookup, target: Record<string, number>): Promise<Plan> {
    const { kin } = this.robot(project);
    const wires = await this.ready(project, lookup);
    if (!wires.length) return { project, lookup, kin, target, wires, keys: [], meshes: [], solids: [] };
    const breathe = breather();
    const poses = poseAt(project, lookup, target, kin);
    const poseOf: PoseOf = (id) => poses.get(id);
    await breathe();
    const { obstacles, barriers } = await this.around(project, lookup, poseOf, breathe);
    const walls = wallsOf(barriers);
    await breathe();
    // The grid of a solid is its shape (one per module), its matrix where it stands.
    const marks: string[] = [];
    for (const wall of walls) {
      marks.push(`${wall.partId}:${wall.field.size.join('x')}:${wall.toWorld.map((n) => round(n, 3)).join(',')};`);
      await breathe();
    }
    const keys: string[] = [];
    for (const ready of wires) {
      keys.push(WireService.dependsOn(ready, WireService.pinsAt(ready, poseOf), walls, marks));
      await breathe();
    }
    const meshes: MeshField[] = [];
    const numbers = new Map<MeshField, number>();
    const solids = obstacles.map((solid) => {
      if (!numbers.has(solid.field)) numbers.set(solid.field, meshes.push(solid.field) - 1);
      return { partId: solid.partId, name: solid.name, shape: numbers.get(solid.field)!, position: solid.position, rotation: solid.rotation };
    });
    this.lain.room = this.clashed.room = Math.max(this.lain.room, 4 * wires.length);
    return { project, lookup, kin, target, wires, keys, meshes, solids };
  }

  /**
   * The poses the wires of a plan are taken through. They are not put into a pose in one
   * go — a wire dropped into a far pose can land on the wrong side of a plate — but taken
   * there: laid as the robot is built, then the joints go to the pose a little at a time and
   * each wire follows from how it lay, as it would if a hand moved the robot. Always from the
   * built pose, so a wire lies the same way in a pose however the robot came to it.
   *
   * Here the stages are only written down — where every solid stands in each — once for all the wires of the plan.
   */
  private stagesOf(plan: Plan): Promise<Stages> {
    let stages = this.staged.get(plan);
    if (!stages) {
      stages = this.stages(plan);
      this.staged.set(plan, stages);
      stages.catch(() => this.staged.delete(plan));
      // Those of the plan being laid now, and of the one before it: a plan whose wires are laid needs them no more.
      if (this.staged.size > 2) this.staged.delete(this.staged.keys().next().value!);
    }
    return stages;
  }

  private async stages({ project, lookup, kin, target }: Plan): Promise<Stages> {
    const breathe = breather();
    const built = restValues(project);
    const farthest = Math.max(0, ...Object.keys(built).map((id) => Math.abs((target[id] ?? built[id]) - built[id])));
    const count = Math.min(MAX_STAGES, Math.max(1, Math.ceil(farthest / STAGE)));
    const fields: DistanceField[] = [];
    const numbers = new Map<DistanceField, number>();
    const numberOf = (field: DistanceField): number => {
      if (!numbers.has(field)) numbers.set(field, fields.push(field) - 1);
      return numbers.get(field)!;
    };
    const steps: Stages['steps'] = [];
    for (let stage = farthest ? 0 : 1; stage <= count; stage++) {
      const share = farthest ? stage / count : 0;
      const poses = poseAt(project, lookup, Object.fromEntries(Object.keys(built).map((id) => [id, built[id] + ((target[id] ?? built[id]) - built[id]) * share])), kin);
      const poseOf: PoseOf = (id) => poses.get(id);
      await breathe();
      const { barriers } = await this.around(project, lookup, poseOf, breathe);
      steps.push({ solids: barriers.map((barrier) => ({ partId: barrier.partId, shape: numberOf(barrier.field), position: barrier.position, rotation: barrier.rotation })), poseOf });
      await breathe();
    }
    return { fields, steps };
  }

  /** One portion of wires laid: the job is written here — where each wire's ties are in every stage — and done by a compute thread (core/wireLay.ts). */
  private async lay(plan: Plan, indices: number[], urgent: boolean): Promise<Lie[]> {
    const stages = await this.stagesOf(plan);
    const wires = indices.map((w) => plan.wires[w]);
    return this.compute.layWires({ fields: stages.fields, chains: wires.map((ready) => ready.chain), stages: stages.steps.map((step) => ({ solids: step.solids, pins: wires.map((ready) => WireService.pinsAt(ready, step.poseOf)) })) }, { urgent });
  }

  /** One portion of wires, as they lie, measured against the meshes of the solids — in a compute thread, like the laying. */
  private clash(plan: Plan, indices: number[], urgent: boolean): Promise<WireClash[]> {
    return this.compute.clashWires({
      meshes: plan.meshes,
      solids: plan.solids,
      wires: indices.map((w) => {
        const { wire, chain } = plan.wires[w];
        const lie = this.lain.get(plan.keys[w]);
        if (!lie) throw new Error(`${wire.name} (${wire.id}) is not laid.`);
        // The solver works on a grid, so a wire lying against a part may be squeezed into it a little: what counts here is its centre line inside a solid, by more than the grid can be wrong.
        return { points: lie.points, length_mm: chain.length_mm, radius: chain.radius, ends: [wire.route[0].partId, wire.route[wire.route.length - 1].partId] as [string, string], skin: chain.radius + GRID_ERROR_MM };
      }),
    }, { urgent });
  }

  /** While a queue has work, the window shows it with the other background work (brief 154). */
  private show(queue: Busy, key: string, label: string): void {
    if (this.shown.has(queue) || !queue.busy) return;
    this.shown.add(queue);
    void this.jobs
      .run({ key, label, place: 'robot' }, async (job) => {
        while (queue.busy) {
          const { done, total } = queue.progress;
          job.progress(total ? done / total : null, `${done} of ${total}`);
          await queue.tick();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        this.shown.delete(queue);
        this.show(queue, key, label);
      });
  }

  /** `asker` wants the wires `indices` of a plan to have their answers in `kept`: those that have none yet are queued; what else it wanted before is let go. */
  private want<R>(queue: WireQueue<Plan, R>, kept: Kept<R>, plan: Plan, indices: number[], asker: string, rank: Rank, retry: boolean): void {
    const asks = indices.flatMap((w) => {
      const key = plan.keys[w];
      return kept.has(key) || (!retry && queue.failure(key)) ? [] : [{ key, plan, index: w, points: plan.wires[w].chain.rest.length / 3 }];
    });
    queue.want(asker, rank, asks);
    this.show(this.laying, 'wires.lay', 'Laying the wires');
    this.show(this.clashing, 'wires.check', 'Checking the wires against the solids');
  }

  /** Waits until the wires `indices` of a plan have their answers in `kept`, having asked for the ones that are missing. */
  private async settled<R>(queue: WireQueue<Plan, R>, kept: Kept<R>, plan: Plan, indices: number[], asker: string, rank: Rank, isStale?: () => boolean): Promise<void> {
    this.want(queue, kept, plan, indices, asker, rank, true);
    for (;;) {
      let missing = 0;
      for (const w of indices) {
        const key = plan.keys[w];
        if (kept.has(key)) continue;
        const failed = queue.failure(key);
        if (failed) throw new Error(failed);
        // Neither there nor on its way: a newer question of the same asker took this one's place.
        if (!queue.holds(key)) throw new JobAborted('superseded', 'Checking the wires');
        missing++;
      }
      if (!missing) return;
      await queue.tick();
      if (isStale?.()) {
        queue.drop(asker);
        throw new JobAborted('superseded', 'Checking the wires');
      }
    }
  }

  /**
   * Every wire (or the ones named) as it lies in the pose the robot stands in, or with its
   * joints at `values` (by mate id): against the solids, and whether it reaches. Wires asked
   * for by name are laid and measured ahead of everything that is waiting.
   */
  async check(project: Project, lookup: ModuleLookup, only?: string[], values?: Record<string, number>, from: CheckFor = {}): Promise<WireReport[]> {
    const plan = await this.planFor(project, lookup, WireService.target(project, values));
    const indices = plan.wires.map((_, w) => w).filter((w) => !only || only.includes(plan.wires[w].wire.id));
    const asker = from.asker ?? `check:${++this.asks}`;
    const rank = only ? RANK.named : RANK.other;
    try {
      await this.settled(this.laying, this.lain, plan, indices, asker, rank, from.isStale);
      await this.settled(this.clashing, this.clashed, plan, indices, asker, rank, from.isStale);
    } finally {
      // A question of its own is asked once: nothing of it stays waiting.
      if (!from.asker) this.forget(asker);
    }
    return indices.map((w) => {
      const { wire, facts } = plan.wires[w];
      return { id: wire.id, name: wire.name, module: wire.moduleId, ...facts, short_mm: this.lain.get(plan.keys[w])!.stretch_mm, ...this.clashed.get(plan.keys[w])! };
    });
  }

  /**
   * How the wires lie, for a window to draw: in the pose the robot stands in, or with its
   * joints at `values`. It never waits: the answer holds the wires that are laid — per wire
   * its points (flat xyz) and its ties, which point of it each holds and the part that tie
   * is on, so the window can move the wire along with those parts by itself while a pose is
   * changing — and `pending` says how many are still being laid: the window asks again for
   * those. `have` is what the window holds already, wire id → the `key` it was given with
   * it: a wire that lies as it did is only named in `same`, not sent again. An answer holds
   * no more than ANSWER_POINTS of wire; `more` says how many laid wires did not fit, for which
   * the window asks again at once. `asker` is the window: what it asked for before and no
   * longer shows is not laid.
   */
  async shapes(values?: Record<string, number>, have: Record<string, string> = {}, asker = 'window'): Promise<{ wires: Record<string, WireShape>; same: string[]; pending: number; more: number }> {
    const { project, lookup } = this.store;
    const plan = await this.planFor(project, lookup, WireService.target(project, values));
    const wires: Record<string, WireShape> = {};
    const same: string[] = [];
    const missing: number[] = [];
    let points = 0;
    let more = 0;
    plan.wires.forEach(({ wire, chain }, w) => {
      const key = plan.keys[w];
      const lie = this.lain.get(key);
      if (!lie) missing.push(w);
      else if (have[wire.id] === key) same.push(wire.id);
      else if (points >= ANSWER_POINTS) more++;
      else {
        points += lie.points.length / 3;
        wires[wire.id] = { key, points: Array.from(lie.points, (n) => round(n, 2)), pins: chain.pins.map((at, t) => ({ at, part: chain.pinParts[t], ...(chain.loosely?.[t] ? { loosely: true as const } : {}) })) };
      }
    });
    // A wire that could not be laid is not tried again with every question of a window: a check tries it again.
    this.want(this.laying, this.lain, plan, missing, asker, RANK.shown, false);
    return { wires, same, pending: missing.filter((w) => this.laying.holds(plan.keys[w])).length, more };
  }

  /** `asker` is gone, or asks no more: what only it was waiting for is not worked on. */
  forget(asker: string): void {
    this.laying.drop(asker);
    this.clashing.drop(asker);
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
