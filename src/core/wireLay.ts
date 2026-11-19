import type { DistanceField } from './distanceField';
import type { MeshField } from './meshField';
import type { Vec3 } from './types';
import { wireClash, type WireClash } from './wireClash';
import { layChain, wallsOf, type Chain, type Lie } from './wirePhysics';

/**
 * Laying wires, and testing them against the solids, as one piece of work on plain data
 * (brief 175). Both are heavy — a second and more for a robot's wires in a new pose — and
 * both are pure: what they need is told in numbers and typed arrays, so the server hands a
 * job to a worker thread (ComputeApi) and stays free for whoever else is asking.
 *
 * A solid is told once, in `fields` / `meshes`, and named by its number wherever it stands:
 * a robot has hundreds of parts and a few dozen shapes.
 */

/** Taken through a pose on the way, the wires get this many steps there. */
const STAGE_STEPS = 20;
/** Steps a wire is given at a time to come to rest, and how often at most. */
const REST_STEPS = 30;
const REST_ROUNDS = 12;
/** Moving less than this in a step, a wire has come to rest. */
const AT_REST_MM = 0.03;

/** A solid where it stands at one moment: its shape by number, and its pose. */
export interface Standing {
  partId: string;
  shape: number;
  position: Vec3;
  rotation: Vec3;
}

export interface WireLayJob {
  /** The distance grids of the shapes; `Standing.shape` is a number in this list. */
  fields: DistanceField[];
  chains: Chain[];
  /**
   * The poses the wires are taken through, in order: where the solids stand in each, and where each wire's
   * ties are (by wire, then by tie). They come to rest in the last; on the way they only follow.
   */
  stages: { solids: Standing[]; pins: Vec3[][] }[];
}

/** A wire given time until it has come to rest (from how it lay, or from the line it was laid along): no longer than it needs. */
function atRest(chain: Chain, pinAt: Vec3[], walls: ReturnType<typeof wallsOf>, from?: Float32Array): Lie {
  let lie = layChain(chain, pinAt, walls, REST_STEPS, from);
  for (let again = 1; again < REST_ROUNDS && lie.moved_mm > AT_REST_MM; again++) lie = layChain(chain, pinAt, walls, REST_STEPS, lie.points);
  return lie;
}

/**
 * How the wires lie in the last pose of the job. They are not put there in one go — a wire dropped into a far pose
 * can land on the wrong side of a plate — but taken there: laid in the first pose, then each follows from how it lay.
 */
export function layWires(job: WireLayJob): Lie[] {
  let lies: Lie[] = [];
  job.stages.forEach((stage, s) => {
    const walls = wallsOf(stage.solids.map((solid) => ({ partId: solid.partId, field: job.fields[solid.shape], position: solid.position, rotation: solid.rotation })));
    const last = s === job.stages.length - 1;
    const before = lies;
    lies = job.chains.map((chain, w) => (last || !before[w] ? atRest(chain, stage.pins[w], walls, before[w]?.points) : layChain(chain, stage.pins[w], walls, STAGE_STEPS, before[w].points)));
  });
  return lies;
}

export interface WireClashJob {
  /** The meshes of the shapes; `Standing.shape` is a number in this list. */
  meshes: MeshField[];
  solids: (Standing & { name: string })[];
  wires: {
    /** Where the wire lies, flat xyz. */
    points: Float32Array;
    length_mm: number;
    radius: number;
    /** The parts its two ends join: the overlap there is its connection. */
    ends: [start: string, end: string];
    /** How deep still counts as touching. */
    skin: number;
  }[];
}

/** Where each wire, as it lies, is inside or pressed into the solids, and what its ends overlap of the parts they join. */
export function clashWires(job: WireClashJob): WireClash[] {
  const obstacles = job.solids.map((solid) => ({ partId: solid.partId, name: solid.name, field: job.meshes[solid.shape], position: solid.position, rotation: solid.rotation }));
  return job.wires.map((wire) => {
    const samples: Vec3[] = [];
    for (let i = 0; i < wire.points.length; i += 3) samples.push([wire.points[i], wire.points[i + 1], wire.points[i + 2]]);
    return wireClash({ samples, length_mm: wire.length_mm, tightest_bend_mm: null }, wire.radius, wire.ends, obstacles, wire.skin);
  });
}
