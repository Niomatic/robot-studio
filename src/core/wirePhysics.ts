import { distanceAt, wayOut, type DistanceField } from './distanceField';
import { poseMatrix } from './math';
import type { Vec3 } from './types';

/**
 * A wire that behaves like one (briefs 56, 207). The line a wire was laid along, in the pose
 * the robot is built in, is the wire at rest; from it a chain of points a few millimetres
 * apart is made. The chain is a soft rod, not a rubber band and not a thread: it keeps its
 * length, it resists bending — so it runs in smooth curves, through its ties too, and holds
 * its own shape over a few centimetres before its weight wins — it never bends tighter than
 * the wire allows, it leaves the part at either end the way it was plugged in there, it hangs
 * under gravity, is held where the route ties it down and is kept out of the solids. When a
 * joint moves, the ties move with their parts and the chain finds its new shape: pulled
 * along, pushed aside by a solid that comes against it, hanging slack — or, if it is too
 * short for the pose, stretched, and that is what gets reported.
 *
 * It is a relaxation, not a simulation in time: it answers "how does the wire lie in this
 * pose", warm-started from how it lay a moment ago.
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
  /**
   * The points of the chain that parts hold, in order along it, and the part each is on: one for every tie of the
   * route, and beside it the points that give the wire its direction there (see buildChain).
   */
  pins: number[];
  pinParts: string[];
  /**
   * For each of those points: held loosely. Such a point is drawn to its place on the part and the wire still
   * gives way there when it has to — how a clip holds the way a wire runs on toward a joint. Absent: all held fast.
   */
  loosely?: boolean[];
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
/**
 * How stiff a wire is, as the length over which it holds its own shape against its weight (what a rod's bending
 * stiffness over its weight per length comes to, to the power of a third), in multiples of the tightest bend it
 * allows: a servo lead that may bend to 5 mm stands out some 30 mm before it droops, a hose of 15 mm three times that.
 */
const HOLDS = 6;
/** A held point in the bending step: this much heavier than a free one. */
const PIN = 1e9;
/** A loosely held point is drawn to its place this many times as strongly as the wire next to it resists bending. */
const GRIP = 2;
/** A chain at rest among solids is as long as its wire to within this share of it (measured on the reference robot: 0.7 % at most). */
const LENGTH_SLIP = 0.015;
/** A wire is not clamped at its ends when it has fewer points than this: there is nothing between the clamps. */
const CLAMPED_FROM = 8;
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
 * tie i and tie i+1 are on parts that can move against each other — there the wire
 * has what it is longer than the laid line (`length` is its own length); with no loose
 * stretch that lies everywhere. A wire shorter than its line is short everywhere. A stretch
 * with wire to spare gets more points, not longer links: a wire folds no finer than its
 * points lie, and a few long links between two ties could only fold sharply.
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
  const line0 = points;
  const m0 = line0.length / 3;

  // Each tie is at the point of that line nearest to it, in order along the wire.
  const at: number[] = [];
  ties.forEach((tie, t) => {
    let best = t === 0 ? 0 : Math.min(m0 - 1, at[t - 1] + 1);
    if (t === ties.length - 1) best = m0 - 1;
    else if (t > 0) {
      let nearest = Infinity;
      for (let i = best; i < m0 - (ties.length - 1 - t); i++) {
        const d = Math.hypot(line0[i * 3] - tie.at[0], line0[i * 3 + 1] - tie.at[1], line0[i * 3 + 2] - tie.at[2]);
        if (d < nearest) {
          nearest = d;
          best = i;
        }
      }
    }
    at.push(best);
  });

  // How long each stretch between two ties was laid, and how much wire it has: what the wire has to spare lies where its ties can move apart.
  const step = (i: number): number => Math.hypot(line0[i * 3 + 3] - line0[i * 3], line0[i * 3 + 4] - line0[i * 3 + 1], line0[i * 3 + 5] - line0[i * 3 + 2]);
  const laidOf = at.slice(1).map((b, s) => {
    let sum = 0;
    for (let i = at[s]; i < b; i++) sum += step(i);
    return sum;
  });
  const laid = laidOf.reduce((a, b) => a + b, 0);
  const laidLoose = laidOf.reduce((a, b, s) => a + (loose[s] ? b : 0), 0);
  const extra = length - laid;
  const everywhere = extra < 0 || laidLoose < 1e-6 ? length / (laid || 1) : 1;
  const inLoose = everywhere === 1 ? 1 + extra / laidLoose : 1;

  // The chain: every stretch as links of about LINK_MM of wire, its points evenly along the laid line of that stretch.
  const chain: number[] = [line0[0], line0[1], line0[2]];
  const lengths: number[] = [];
  const pins: number[] = [0];
  laidOf.forEach((way, s) => {
    const own = way * everywhere * (loose[s] ? inLoose : 1);
    const count = Math.max(1, Math.round(own / LINK_MM));
    let i = at[s];
    let passed = 0;
    for (let k = 1; k < count; k++) {
      const want = (way * k) / count;
      while (i + 1 < at[s + 1] && passed + step(i) < want) passed += step(i++);
      const u = Math.min(1, (want - passed) / (step(i) || 1));
      for (let a = 0; a < 3; a++) chain.push(line0[i * 3 + a] + (line0[i * 3 + 3 + a] - line0[i * 3 + a]) * u);
    }
    const end = at[s + 1] * 3;
    chain.push(line0[end], line0[end + 1], line0[end + 2]);
    for (let k = 0; k < count; k++) lengths.push(own / count);
    pins.push(chain.length / 3 - 1);
  });
  const rest = Float32Array.from(chain);
  const n = rest.length / 3;
  const links = Float32Array.from(lengths);
  const total = lengths.reduce((a, b) => a + b, 0);
  // A tie holds more than a point: like a plug or a clip it holds the way the wire runs through it. So the point next
  // to a tie's own is held by the same part. Held fast: the one inward of either end — the wire leaves a plug the way
  // it was plugged in — and, at a tie on the way, the one toward a tie the wire cannot move against: laid along a
  // frame it passes its clips without a kink. Toward a tie that can move away it is held loosely: the wire sets out
  // the way the clip points, and gives way when the joint pulls it round.
  if (n < CLAMPED_FROM) return { rest, links, pins, pinParts: ties.map((t) => t.partId), radius, bend, length_mm: total };
  const holder = new Map<number, { part: string; loosely: boolean }>();
  const lastTie = pins.length - 1;
  pins.forEach((p, t) => holder.set(p, { part: ties[t].partId, loosely: false }));
  pins.forEach((p, t) => {
    for (const q of [p - 1, p + 1]) {
      const fast = q < p ? t === lastTie || (t > 0 && !loose[t - 1]) : t === 0 || (t < lastTie && !loose[t]);
      if (!(q > (t > 0 ? pins[t - 1] : -1) && q < (t + 1 < pins.length ? pins[t + 1] : n)) || holder.has(q)) continue;
      holder.set(q, { part: ties[t].partId, loosely: !fast });
      // Held a link's length from the tie, the way the line runs there: where the stretch has wire to spare its points lie closer than that.
      const dx = rest[q * 3] - rest[p * 3], dy = rest[q * 3 + 1] - rest[p * 3 + 1], dz = rest[q * 3 + 2] - rest[p * 3 + 2];
      const far = links[Math.min(p, q)] / (Math.hypot(dx, dy, dz) || 1);
      rest[q * 3] = rest[p * 3] + dx * far;
      rest[q * 3 + 1] = rest[p * 3 + 1] + dy * far;
      rest[q * 3 + 2] = rest[p * 3 + 2] + dz * far;
    }
  });
  const heldAt = [...holder.keys()].sort((a, b) => a - b);
  const loosely = heldAt.map((p) => holder.get(p)!.loosely);
  return { rest, links, pins: heldAt, pinParts: heldAt.map((p) => holder.get(p)!.part), ...(loosely.some(Boolean) ? { loosely } : {}), radius, bend, length_mm: total };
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
 * the solids (see wallsOf; none: the wire alone, as a window follows a pose with). `start` is how it lay a moment ago (for a pose that changed a little);
 * without it the chain starts from the laid line, carried along by its ties. `steps` is how
 * long it is given to settle: a few when warm, some dozens when starting cold.
 */
export function layChain(chain: Chain, pinAt: Vec3[], solids: Wall[], steps: number, start?: Float32Array | null): Lie {
  const { rest, links, pins, radius } = chain;
  const n = rest.length / 3;
  const x = new Float32Array(n * 3);
  // Held fast, and drawn to its place (held loosely): by which pin.
  const held = new Int16Array(n).fill(-1);
  const drawn = new Int16Array(n).fill(-1);
  pins.forEach((p, t) => ((chain.loosely?.[t] ? drawn : held)[p] = t));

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
    if (held[p] !== t) return;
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
  const near: number[][] = walls.length ? Array.from({ length: n }, () => []) : [];
  const look = () => {
    if (!walls.length) return;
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
    if (!walls.length) return;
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

  // Its stiffness. Bending is what a rod stores energy in: the sum over its points of how far each is off the middle
  // of its two neighbours, squared. Each step the chain is moved to where that energy and the way there balance — an
  // implicit step, so a stiff wire costs no more steps than a limp one: five numbers a row, the same rows for the
  // whole call (the held points do not change), factored once and solved three times a step. Against the sag of a
  // step it comes to rest where a rod of this stiffness would under its weight (HOLDS).
  const stiff = (SAG_MM * (HOLDS * chain.bend) ** 3) / LINK_MM ** 4;
  const pd = new Float64Array(n), pe = new Float64Array(n), pf = new Float64Array(n), pz = new Float64Array(n);
  if (n >= 3) {
    const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = 1 + (held[i] >= 0 ? PIN : drawn[i] >= 0 ? GRIP * stiff : 0);
    for (let j = 1; j + 1 < n; j++) {
      a[j - 1] += stiff;
      a[j] += 4 * stiff;
      a[j + 1] += stiff;
      b[j - 1] -= 2 * stiff;
      b[j] -= 2 * stiff;
      c[j - 1] += stiff;
    }
    // L·D·Lᵀ of the five-banded rows: pe is L one below the diagonal, pf two below.
    pd[0] = a[0];
    pe[1] = b[0] / pd[0];
    pd[1] = a[1] - pe[1] * pe[1] * pd[0];
    for (let i = 2; i < n; i++) {
      pf[i] = c[i - 2] / pd[i - 2];
      pe[i] = (b[i - 1] - pf[i] * pe[i - 1] * pd[i - 2]) / pd[i - 1];
      pd[i] = a[i] - pe[i] * pe[i] * pd[i - 1] - pf[i] * pf[i] * pd[i - 2];
    }
  }
  const stiffen = () => {
    if (n < 3) return;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < n; i++) {
        const own = held[i] >= 0 ? x[i * 3 + k] * (1 + PIN) : drawn[i] >= 0 ? x[i * 3 + k] + GRIP * stiff * pinAt[drawn[i]][k] : x[i * 3 + k];
        pz[i] = own - (i > 0 ? pe[i] * pz[i - 1] : 0) - (i > 1 ? pf[i] * pz[i - 2] : 0);
      }
      for (let i = n - 1; i >= 0; i--) {
        pz[i] = pz[i] / pd[i] - (i + 1 < n ? pe[i + 1] * pz[i + 1] : 0) - (i + 2 < n ? pf[i + 2] * pz[i + 2] : 0);
        if (held[i] < 0) x[i * 3 + k] = pz[i];
      }
    }
  };

  /** Nowhere does it bend tighter than it may: over two links, and over three, its ends are as far apart as on the tightest circle it may follow. */
  const unkink = () => {
    for (let i = 0; i + 2 < n; i++) {
      const two = links[i] + links[i + 1];
      const half = two / 4 / chain.bend;
      apart(i, i + 2, two * Math.sqrt(Math.max(0, 1 - half * half)), 1, true);
      if (i + 3 < n) {
        const three = two + links[i + 2];
        apart(i, i + 3, 2 * chain.bend * Math.sin(Math.min(Math.PI / 2, three / 2 / chain.bend)), 1, true);
      }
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
    stiffen();
    for (let pass = 0; pass < 3; pass++) {
      lengths();
      unkink();
      keepOut();
      hold();
    }
    // Whatever the bending and the solids did to it, it is as long as it is, it is not kinked — and it ends the step outside the solids.
    lengths();
    unkink();
    lengths();
    keepOut();
    hold();
  }

  // Too short: between two ties it has less wire than the straight way from one to the other.
  let stretch = 0;
  const fast = pins.map((_, t) => t).filter((t) => held[pins[t]] === t);
  for (let f = 0; f + 1 < fast.length; f++) {
    const t = fast[f], u = fast[f + 1];
    let has = 0;
    for (let i = pins[t]; i < pins[u]; i++) has += links[i];
    stretch += Math.max(0, Math.hypot(pinAt[u][0] - pinAt[t][0], pinAt[u][1] - pinAt[t][1], pinAt[u][2] - pinAt[t][2]) - has);
  }
  // Or the solids leave it no way as short as it is: caught round a part its ties pull it past, it ends up longer than
  // itself. A wire does not stretch — beyond what a chain of points is ever off by, that too is wire it does not have.
  let lies = 0;
  for (let i = 0; i < m; i++) lies += Math.hypot(x[i * 3 + 3] - x[i * 3], x[i * 3 + 4] - x[i * 3 + 1], x[i * 3 + 5] - x[i * 3 + 2]);
  stretch = Math.max(stretch, lies - chain.length_mm - Math.max(1, chain.length_mm * LENGTH_SLIP));
  let moved = 0;
  if (steps > 0) for (let i = 0; i < n * 3; i += 3) moved = Math.max(moved, Math.hypot(x[i] - last[i], x[i + 1] - last[i + 1], x[i + 2] - last[i + 2]));
  return { points: x, moved_mm: moved, stretch_mm: Math.round(stretch * 10) / 10 };
}
