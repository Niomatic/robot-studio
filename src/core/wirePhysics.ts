import { distanceAt, wayOut, type DistanceField } from './distanceField';
import { poseMatrix } from './math';
import type { Vec3 } from './types';

/**
 * A wire that behaves like one (brief 56). The line a wire was laid along, in the pose
 * the robot is built in, is the wire at rest; from it a chain of points a few millimetres
 * apart is made. The chain keeps its length, does not bend tighter than the wire allows,
 * hangs under gravity, is held where the route ties it down and is kept out of the solids.
 * When a joint moves, the ties move with their parts and the chain finds its new shape:
 * pulled along, pushed aside, hanging slack — or, if it is too short for the pose, stretched,
 * and that is what gets reported.
 *
 * It is a relaxation (position-based dynamics), not a simulation in time: it answers "how
 * does the wire lie in this pose", warm-started from how it lay a moment ago.
 */

/** A solid a wire lies against: its distance grid in its own frame, and where it stands. */
export interface Barrier {
  partId: string;
  field: DistanceField;
  position: Vec3;
  rotation: Vec3;
}

export interface Chain {
  /** The points of the chain along the laid line, flat xyz. */
  rest: Float32Array;
  /** The length each link keeps (one fewer than points). */
  links: Float32Array;
  /** For every tie of the route, in order: the point of the chain it holds, and the part it is on. */
  pins: number[];
  pinParts: string[];
  radius: number;
  /** The tightest radius it may bend to. */
  bend: number;
  /** Its own length: the sum of its links. */
  length_mm: number;
}

export interface Lie {
  /** Where the chain lies, flat xyz. */
  points: Float32Array;
  /** How far its fastest point went in the last step: near 0 when it has come to rest. */
  moved_mm: number;
  /** How much longer than itself it has to be to reach in this pose; 0 when it reaches. */
  stretch_mm: number;
}

/** Points of the chain are about this far apart. */
export const LINK_MM = 4;
/** How far gravity moves a free point in one step: small, so the chain settles instead of swinging. */
const SAG_MM = 0.08;
const DAMPING = 0.82;
/** How strongly a wire straightens itself (0: a rope, 1: a rod). */
const STIFFNESS = 0.035;
/** A wire rests this far off a surface. */
const SKIN_MM = 0.5;
/** How far a point may get before the solids near it are looked up again, and how many steps that is. */
const ROOM_MM = 6;
const LOOK_EVERY = 8;
/** At an end a wire overlaps the part it joins at most this far in: its connection (as in core/wireClash.ts). */
const CONNECTION_MM = 45;

/**
 * The chain of a wire from the line it was laid along. `line` is that line as points
 * (core/routes.ts), `ties` the places of its route on it, in order; `loose[i]` says that
 * tie i and tie i+1 are on parts that can move against each other — there the wire is
 * has what it is longer than the laid line (`length` is its own length); with no loose
 * stretch that lies everywhere. A wire shorter than its line is short everywhere.
 */
export function buildChain(line: Vec3[], ties: { at: Vec3; partId: string }[], loose: boolean[], length: number, radius: number, bend: number): Chain {
  // The laid line again, as points evenly apart.
  const points: number[] = [];
  let carry = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let s = carry;
    for (; s < length; s += LINK_MM) points.push(a[0] + ((b[0] - a[0]) * s) / length, a[1] + ((b[1] - a[1]) * s) / length, a[2] + ((b[2] - a[2]) * s) / length);
    carry = s - length;
  }
  const last = line[line.length - 1];
  const n0 = points.length / 3;
  // The end of the line is always a point of the chain; a last link that would be a sliver is merged into it.
  if (n0 > 1 && Math.hypot(points[n0 * 3 - 3] - last[0], points[n0 * 3 - 2] - last[1], points[n0 * 3 - 1] - last[2]) < LINK_MM / 3) points.length -= 3;
  points.push(last[0], last[1], last[2]);
  const rest = Float32Array.from(points);
  const n = rest.length / 3;

  // Each tie holds the point of the chain nearest to it, in order along the wire.
  const pins: number[] = [];
  ties.forEach((tie, t) => {
    let best = t === 0 ? 0 : Math.min(n - 1, pins[t - 1] + 1);
    if (t === ties.length - 1) best = n - 1;
    else if (t > 0) {
      let nearest = Infinity;
      for (let i = best; i < n - (ties.length - 1 - t); i++) {
        const d = Math.hypot(rest[i * 3] - tie.at[0], rest[i * 3 + 1] - tie.at[1], rest[i * 3 + 2] - tie.at[2]);
        if (d < nearest) {
          nearest = d;
          best = i;
        }
      }
    }
    pins.push(best);
  });

  const links = new Float32Array(n - 1);
  const free = new Uint8Array(n - 1);
  let span = 0;
  let laid = 0;
  let laidLoose = 0;
  for (let i = 0; i < n - 1; i++) {
    while (span + 1 < pins.length - 1 && i >= pins[span + 1]) span++;
    links[i] = Math.hypot(rest[i * 3 + 3] - rest[i * 3], rest[i * 3 + 4] - rest[i * 3 + 1], rest[i * 3 + 5] - rest[i * 3 + 2]);
    free[i] = loose[span] ? 1 : 0;
    laid += links[i];
    if (free[i]) laidLoose += links[i];
  }
  const extra = length - laid;
  const everywhere = extra < 0 || laidLoose < 1e-6 ? length / laid : 1;
  const inLoose = everywhere === 1 ? 1 + extra / laidLoose : 1;
  let total = 0;
  for (let i = 0; i < n - 1; i++) {
    links[i] *= everywhere * (free[i] ? inLoose : 1);
    total += links[i];
  }
  return { rest, links, pins, pinParts: ties.map((t) => t.partId), radius, bend, length_mm: total };
}

/** A barrier ready to be asked: its frame as plain numbers, and its box in the world. */
export interface Wall {
  partId: string;
  field: DistanceField;
  toLocal: number[];
  toWorld: number[];
  lo: Vec3;
  hi: Vec3;
}

function wallOf(barrier: Barrier): Wall {
  const world = poseMatrix(barrier.position, barrier.rotation);
  const { origin, cell, size } = barrier.field;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  const e = world.elements;
  for (let corner = 0; corner < 8; corner++) {
    const x = origin[0] + (corner & 1 ? (size[0] - 1) * cell : 0), y = origin[1] + (corner & 2 ? (size[1] - 1) * cell : 0), z = origin[2] + (corner & 4 ? (size[2] - 1) * cell : 0);
    const w = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    for (let k = 0; k < 3; k++) {
      if (w[k] < lo[k]) lo[k] = w[k];
      if (w[k] > hi[k]) hi[k] = w[k];
    }
  }
  return { partId: barrier.partId, field: barrier.field, toLocal: world.clone().invert().elements.slice(), toWorld: e.slice(), lo, hi };
}

/** The solids of a pose made ready once, for every wire that is laid among them. */
export const wallsOf = (barriers: Barrier[]): Wall[] => barriers.map(wallOf);

/**
 * How the chain lies with its ties at `pinAt` (the place of every pin, in the world) among
 * the solids (see wallsOf). `start` is how it lay a moment ago (for a pose that changed a little);
 * without it the chain starts from the laid line, carried along by its ties. `steps` is how
 * long it is given to settle: a few when warm, some dozens when starting cold.
 */
export function layChain(chain: Chain, pinAt: Vec3[], solids: Wall[], steps: number, start?: Float32Array | null): Lie {
  const { rest, links, pins, radius } = chain;
  const n = rest.length / 3;
  const x = new Float32Array(n * 3);
  const held = new Int16Array(n).fill(-1);
  pins.forEach((p, t) => (held[p] = t));

  if (start && start.length === x.length) x.set(start);
  else {
    // The laid line, each point moved by what its ties moved: the ties' own moves, shared out between them along the chain.
    for (let t = 0; t + 1 < pins.length; t++) {
      const a = pins[t], b = pins[t + 1];
      for (let i = a; i <= b; i++) {
        const u = b === a ? 0 : (i - a) / (b - a);
        for (let k = 0; k < 3; k++) x[i * 3 + k] = rest[i * 3 + k] + (pinAt[t][k] - rest[a * 3 + k]) * (1 - u) + (pinAt[t + 1][k] - rest[b * 3 + k]) * u;
      }
    }
  }
  const before = x.slice();
  const hold = () => pins.forEach((p, t) => {
    x[p * 3] = pinAt[t][0];
    x[p * 3 + 1] = pinAt[t][1];
    x[p * 3 + 2] = pinAt[t][2];
  });
  hold();

  // Only the solids the wire can reach are asked about.
  const reach = radius + 12;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    if (x[i * 3 + k] < lo[k]) lo[k] = x[i * 3 + k];
    if (x[i * 3 + k] > hi[k]) hi[k] = x[i * 3 + k];
  }
  const walls = solids.filter((w) => !(w.lo[0] > hi[0] + reach || w.hi[0] < lo[0] - reach || w.lo[1] > hi[1] + reach || w.hi[1] < lo[1] - reach || w.lo[2] > hi[2] + reach || w.hi[2] < lo[2] - reach));
  // Where a wire joins a part it overlaps it on purpose. From each end: for as long as it lies inside the part it joins
  // there — its connection, the same that the clash check lets pass. At a tie in between: for a link or two.
  const deep = (wall: Wall, i: number): boolean => {
    const L = wall.toLocal, px = x[i * 3], py = x[i * 3 + 1], pz = x[i * 3 + 2];
    return distanceAt(wall.field, L[0] * px + L[4] * py + L[8] * pz + L[12], L[1] * px + L[5] * py + L[9] * pz + L[13], L[2] * px + L[6] * py + L[10] * pz + L[14]) < radius + SKIN_MM;
  };
  const ends = Math.ceil(CONNECTION_MM / LINK_MM);
  const exempt = walls.map((wall) => {
    const free = new Uint8Array(n);
    if (wall.partId === chain.pinParts[0]) for (let i = 0; i < n && i <= ends && (i < 2 || deep(wall, i)); i++) free[i] = 1;
    if (wall.partId === chain.pinParts[chain.pinParts.length - 1]) for (let i = n - 1; i >= 0 && i >= n - 1 - ends && (i > n - 3 || deep(wall, i)); i--) free[i] = 1;
    for (let t = 1; t + 1 < pins.length; t++) {
      if (chain.pinParts[t] === wall.partId) for (let i = Math.max(0, pins[t] - 1); i <= Math.min(n - 1, pins[t] + 1); i++) free[i] = 1;
    }
    return free;
  });

  // Which solids each point may touch. A wire runs past a hundred parts and touches a few: the list is made again
  // every few steps, with room for how far a point gets in the meantime.
  const near: number[][] = Array.from({ length: n }, () => []);
  const look = () => {
    for (let i = 0; i < n; i++) {
      const px = x[i * 3], py = x[i * 3 + 1], pz = x[i * 3 + 2];
      const list = near[i];
      list.length = 0;
      if (held[i] >= 0) continue;
      for (let w = 0; w < walls.length; w++) {
        const wall = walls[w];
        if (px < wall.lo[0] - ROOM_MM || px > wall.hi[0] + ROOM_MM || py < wall.lo[1] - ROOM_MM || py > wall.hi[1] + ROOM_MM || pz < wall.lo[2] - ROOM_MM || pz > wall.hi[2] + ROOM_MM) continue;
        if (!exempt[w][i]) list.push(w);
      }
    }
  };

  const grad: Vec3 = [0, 0, 0];
  const keepOut = () => {
    for (let i = 0; i < n; i++) {
      for (const w of near[i]) {
        const wall = walls[w];
        const L = wall.toLocal, W = wall.toWorld;
        const px = x[i * 3], py = x[i * 3 + 1], pz = x[i * 3 + 2];
        if (px < wall.lo[0] || px > wall.hi[0] || py < wall.lo[1] || py > wall.hi[1] || pz < wall.lo[2] || pz > wall.hi[2]) continue;
        const lx = L[0] * px + L[4] * py + L[8] * pz + L[12], ly = L[1] * px + L[5] * py + L[9] * pz + L[13], lz = L[2] * px + L[6] * py + L[10] * pz + L[14];
        const d = distanceAt(wall.field, lx, ly, lz);
        if (d >= radius + SKIN_MM) continue;
        wayOut(wall.field, lx, ly, lz, grad);
        const g = Math.hypot(grad[0], grad[1], grad[2]);
        if (g < 1e-6) continue;
        // Out along the way the distance grows, but never more than a link at once.
        const push = Math.min(LINK_MM, radius + SKIN_MM - d) / g;
        x[i * 3] += (W[0] * grad[0] + W[4] * grad[1] + W[8] * grad[2]) * push;
        x[i * 3 + 1] += (W[1] * grad[0] + W[5] * grad[1] + W[9] * grad[2]) * push;
        x[i * 3 + 2] += (W[2] * grad[0] + W[6] * grad[1] + W[10] * grad[2]) * push;
      }
    }
    // The middle of every link too: a thin plate fits between two points of the chain, and a wire with a point on
    // either side of it would stay threaded through it. Both ends of the link go the way out from its middle.
    for (let i = 0; i + 1 < n; i++) {
      for (const w of near[i]) {
        if (exempt[w][i + 1]) continue;
        const wall = walls[w];
        const L = wall.toLocal, W = wall.toWorld;
        const px = (x[i * 3] + x[i * 3 + 3]) / 2, py = (x[i * 3 + 1] + x[i * 3 + 4]) / 2, pz = (x[i * 3 + 2] + x[i * 3 + 5]) / 2;
        if (px < wall.lo[0] || px > wall.hi[0] || py < wall.lo[1] || py > wall.hi[1] || pz < wall.lo[2] || pz > wall.hi[2]) continue;
        const lx = L[0] * px + L[4] * py + L[8] * pz + L[12], ly = L[1] * px + L[5] * py + L[9] * pz + L[13], lz = L[2] * px + L[6] * py + L[10] * pz + L[14];
        const d = distanceAt(wall.field, lx, ly, lz);
        if (d >= radius) continue;
        wayOut(wall.field, lx, ly, lz, grad);
        const g = Math.hypot(grad[0], grad[1], grad[2]);
        if (g < 1e-6) continue;
        const push = Math.min(LINK_MM, radius + SKIN_MM - d) / g;
        const mx = (W[0] * grad[0] + W[4] * grad[1] + W[8] * grad[2]) * push, my = (W[1] * grad[0] + W[5] * grad[1] + W[9] * grad[2]) * push, mz = (W[2] * grad[0] + W[6] * grad[1] + W[10] * grad[2]) * push;
        for (const j of [i, i + 1]) {
          if (held[j] >= 0) continue;
          x[j * 3] += mx;
          x[j * 3 + 1] += my;
          x[j * 3 + 2] += mz;
        }
      }
    }
  };
  /** Moves points i and j so that they are `want` apart (or at least that far, with `least`), each by its share. */
  const apart = (i: number, j: number, want: number, share: number, least: boolean) => {
    const dx = x[j * 3] - x[i * 3], dy = x[j * 3 + 1] - x[i * 3 + 1], dz = x[j * 3 + 2] - x[i * 3 + 2];
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-9 || (least && d >= want)) return;
    const wi = held[i] >= 0 ? 0 : 1, wj = held[j] >= 0 ? 0 : 1;
    if (wi + wj === 0) return;
    const move = ((d - want) / d / (wi + wj)) * share;
    x[i * 3] += dx * move * wi;
    x[i * 3 + 1] += dy * move * wi;
    x[i * 3 + 2] += dz * move * wi;
    x[j * 3] -= dx * move * wj;
    x[j * 3 + 1] -= dy * move * wj;
    x[j * 3 + 2] -= dz * move * wj;
  };

  // Its length. Correcting one link after another creeps along a chain far too slowly to hold a taut wire up, so all
  // links are corrected together: what each has to give is a tridiagonal system (a link only pulls on its two
  // neighbours), solved outright. That answer only holds nearby: where the links are far from their lengths (a wire
  // too short for its ties, or one squeezed straight that has to buckle) it would throw the points far away. The
  // term on the diagonal keeps a step to about 2 mm; it grows with how far off the links are and vanishes as they
  // come right, which is what holds a taut wire straight.
  const m = n - 1;
  const lower = new Float64Array(m), diag = new Float64Array(m), upper = new Float64Array(m), rhs = new Float64Array(m);
  const dir = new Float64Array(m * 3);
  const lengths = () => {
    let off = 0;
    for (let i = 0; i < m; i++) {
      const dx = x[i * 3 + 3] - x[i * 3], dy = x[i * 3 + 4] - x[i * 3 + 1], dz = x[i * 3 + 5] - x[i * 3 + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-9;
      dir[i * 3] = dx / d;
      dir[i * 3 + 1] = dy / d;
      dir[i * 3 + 2] = dz / d;
      rhs[i] = links[i] - d;
      if (Math.abs(rhs[i]) > off) off = Math.abs(rhs[i]);
    }
    const near = 1e-9 + (off * off) / 16;
    for (let i = 0; i < m; i++) {
      const wa = held[i] >= 0 ? 0 : 1, wb = held[i + 1] >= 0 ? 0 : 1;
      diag[i] = wa + wb + near;
      lower[i] = i > 0 ? -wa * (dir[i * 3] * dir[i * 3 - 3] + dir[i * 3 + 1] * dir[i * 3 - 2] + dir[i * 3 + 2] * dir[i * 3 - 1]) : 0;
      upper[i] = i + 1 < m ? -wb * (dir[i * 3] * dir[i * 3 + 3] + dir[i * 3 + 1] * dir[i * 3 + 4] + dir[i * 3 + 2] * dir[i * 3 + 5]) : 0;
    }
    // Thomas: forward, then back; rhs ends up as what each link gives.
    for (let i = 1; i < m; i++) {
      const f = lower[i] / diag[i - 1];
      diag[i] -= f * upper[i - 1];
      rhs[i] -= f * rhs[i - 1];
    }
    rhs[m - 1] /= diag[m - 1];
    for (let i = m - 2; i >= 0; i--) rhs[i] = (rhs[i] - upper[i] * rhs[i + 1]) / diag[i];
    for (let j = 0; j < n; j++) {
      if (held[j] >= 0) continue;
      const before_ = j > 0 ? rhs[j - 1] : 0, after_ = j < m ? rhs[j] : 0;
      for (let k = 0; k < 3; k++) x[j * 3 + k] += (j > 0 ? dir[(j - 1) * 3 + k] * before_ : 0) - (j < m ? dir[j * 3 + k] * after_ : 0);
    }
  };

  const last = new Float32Array(n * 3);
  for (let step = 0; step < steps; step++) {
    if (step === steps - 1) last.set(x);
    if (step % LOOK_EVERY === 0) look();
    // Carry on a little as it was moving, and sink a little.
    for (let i = 0; i < n; i++) {
      if (held[i] >= 0) continue;
      for (let k = 0; k < 3; k++) {
        const now = x[i * 3 + k];
        x[i * 3 + k] = now + (now - before[i * 3 + k]) * DAMPING - (k === 2 ? SAG_MM : 0);
        before[i * 3 + k] = now;
      }
    }
    for (let pass = 0; pass < 3; pass++) {
      lengths();
      // Its stiffness: it straightens itself a little everywhere, and nowhere bends tighter than it may.
      for (let i = 0; i + 2 < n; i++) {
        const two = links[i] + links[i + 1];
        const half = two / 4 / chain.bend;
        apart(i, i + 2, two * Math.sqrt(Math.max(0, 1 - half * half)), 1, true);
        apart(i, i + 2, two, STIFFNESS, false);
        // The same over three links: on the tightest circle it may follow, its ends are this far apart.
        if (i + 3 < n) {
          const three = two + links[i + 2];
          apart(i, i + 3, 2 * chain.bend * Math.sin(Math.min(Math.PI / 2, three / 2 / chain.bend)), 1, true);
        }
      }
      keepOut();
      hold();
    }
    // Whatever the bending and the solids did to it, it is as long as it is — and it ends the step outside the solids.
    lengths();
    lengths();
    keepOut();
    hold();
  }

  // Too short: between two ties it has less wire than the straight way from one to the other.
  let stretch = 0;
  for (let t = 0; t + 1 < pins.length; t++) {
    let has = 0;
    for (let i = pins[t]; i < pins[t + 1]; i++) has += links[i];
    stretch += Math.max(0, Math.hypot(pinAt[t + 1][0] - pinAt[t][0], pinAt[t + 1][1] - pinAt[t][1], pinAt[t + 1][2] - pinAt[t][2]) - has);
  }
  let moved = 0;
  if (steps > 0) for (let i = 0; i < n * 3; i += 3) moved = Math.max(moved, Math.hypot(x[i] - last[i], x[i + 1] - last[i + 1], x[i + 2] - last[i + 2]));
  return { points: x, moved_mm: moved, stretch_mm: Math.round(stretch * 10) / 10 };
}
