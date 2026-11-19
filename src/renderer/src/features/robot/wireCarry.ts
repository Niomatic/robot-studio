import { Vector3 } from 'three';
import type { Pose } from '@core/joints';
import { poseMatrix } from '@core/math';
import { shared } from '@core/share';
import type { Vec3 } from '@core/types';
import { layChain, type Chain } from '@core/wirePhysics';

/** A wire as the server laid it: its points (flat xyz), and which of them a part holds, with that part (`loosely`: only drawn to its place there). `key` names what that shape depends on: the server sends a wire again only when it has another. */
export interface Lying {
  key?: string;
  points: number[];
  pins: { at: number; part: string; loosely?: true }[];
}

/** What a wire is as far as its bending goes: half its thickness, and the tightest radius it may bend to. */
export interface WireBody {
  radius: number;
  bend: number;
}

/** Where a part stood or stands; unknown when the part is not there. */
type Stand = Pose | undefined;

const STILL: [number, number, number] = [0, 0, 0];
const p = new Vector3();

const same = (a: Pose, b: Pose): boolean => a === b || (a.position.every((n, k) => Math.abs(n - b.position[k]) < 1e-6) && a.rotation.every((n, k) => Math.abs(n - b.rotation[k]) < 1e-6));

/**
 * A wire as it lay, carried along by the parts it is tied to (brief 69): each tie goes with
 * its part — from where the part stood when the wire was laid (`then`, tie by tie) to where
 * it stands (`now`) — and the stretch between two ties shares out what they moved. When no
 * tie moved it is the points themselves, the same list: nothing to draw again.
 */
export function carried(lying: Lying, then: readonly Stand[], now: readonly Stand[]): number[] {
  const { points, pins } = lying;
  const shifts = pins.map(({ at }, t): [number, number, number] | null => {
    const from = then[t], to = now[t];
    if (!from || !to || same(from, to)) return null;
    p.set(points[at * 3], points[at * 3 + 1], points[at * 3 + 2]).applyMatrix4(poseMatrix(to.position, to.rotation).multiply(poseMatrix(from.position, from.rotation).invert()));
    return [p.x - points[at * 3], p.y - points[at * 3 + 1], p.z - points[at * 3 + 2]];
  });
  if (shifts.every((shift) => !shift)) return points;
  const out = points.slice();
  for (let t = 0; t + 1 < pins.length; t++) {
    const a = pins[t].at, b = pins[t + 1].at;
    const da = shifts[t] ?? STILL, db = shifts[t + 1] ?? STILL;
    for (let i = a; i <= b; i++) {
      const u = b === a ? 0 : (i - a) / (b - a);
      for (let k = 0; k < 3; k++) out[i * 3 + k] = points[i * 3 + k] + da[k] * (1 - u) + db[k] * u;
    }
  }
  return out;
}

/** A wire the window holds: as the server laid it, where its parts stood when it was asked for, and what the wire was then. */
export interface HeldWire {
  lying: Lying;
  poses: ReadonlyMap<string, Pose>;
  made: string;
}

/**
 * What the window holds after an answer of the server. A wire that came is held as it came,
 * laid for where the parts stood when the question went out (`poses`). Every other wire the
 * window has a shape of keeps it — the server says it lies as held, or is still laying it,
 * or it did not fit into this answer: it goes on being carried along by its parts from where
 * it last lay, so a wire never falls back onto its route while its new shape is on the way.
 * A wire that is none of the robot's any more (`made`: what each wire is, by id), or was made
 * anew since, is let go. Nothing new: the very record it was.
 */
export function heldAfter(before: Readonly<Record<string, HeldWire>>, came: Readonly<Record<string, Lying>>, poses: ReadonlyMap<string, Pose>, made: ReadonlyMap<string, string>): Record<string, HeldWire> {
  const out: Record<string, HeldWire> = {};
  let kept = 0, count = 0;
  for (const [id, what] of made) {
    const old = before[id]?.made === what ? before[id] : undefined;
    const got = came[id];
    // The same points under another name of what they depend on: the list is kept, so whoever draws it leaves it.
    const lying = got ? shared(old?.lying, got) : undefined;
    const now = !lying || lying === old?.lying ? old : { lying, poses, made: what };
    if (!now) continue;
    out[id] = now;
    count++;
    if (now === before[id]) kept++;
  }
  return kept === count && count === Object.keys(before).length ? (before as Record<string, HeldWire>) : out;
}

/** What a wire was last carried from and to, and what came of it. */
interface Carried {
  lying: Lying;
  then: Stand[];
  now: Stand[];
  shape: ArrayLike<number>;
  /** When it followed its ties as a wire: its chain, where its held points are, how it lies so far, and how many rounds it was given since its ties last moved. */
  follow?: { chain: Chain; pinAt: Vec3[]; points: Float32Array; rounds: number };
}

/** A wire that follows a pose is given this many steps of its physics each time the pose changes … */
const FOLLOW_STEPS = 4;
/** … as long as no more points of wire than this move at once (measured: a leg of the hexapod is 600, and costs a millisecond): beyond it the wires are carried as they lay. */
export const FOLLOW_POINTS = 1500;
/** Once its ties stand still a wire is given this many more rounds at most to come to rest, and has come to rest when it moves less than this in a step. */
const SETTLE_ROUNDS = 30;
const AT_REST_MM = 0.05;

/**
 * The laid wire as the chain its physics works on (core/wirePhysics.ts): its links as long as
 * they lie, its held points the server's. Made once for a shape the server sent.
 */
const chains = new WeakMap<Lying, Chain>();
function chainOf(lying: Lying, body: WireBody): Chain {
  let chain = chains.get(lying);
  if (!chain) {
    const rest = Float32Array.from(lying.points);
    const links = new Float32Array(Math.max(0, rest.length / 3 - 1));
    let length = 0;
    for (let i = 0; i < links.length; i++) length += links[i] = Math.hypot(rest[i * 3 + 3] - rest[i * 3], rest[i * 3 + 4] - rest[i * 3 + 1], rest[i * 3 + 5] - rest[i * 3 + 2]);
    const loosely = lying.pins.map((pin) => !!pin.loosely);
    chain = { rest, links, pins: lying.pins.map((pin) => pin.at), pinParts: lying.pins.map((pin) => pin.part), ...(loosely.some(Boolean) ? { loosely } : {}), radius: body.radius, bend: body.bend, length_mm: length };
    chains.set(lying, chain);
  }
  return chain;
}

/**
 * Carries wires and remembers each answer: a wire whose shape and whose parts are the very
 * objects they were — where they stood, where they stand — gets the list it got before, so
 * a robot that moves one leg carries the wires of that leg and whoever draws the others
 * sees that they did not change.
 *
 * A wire whose parts did move follows them as a wire, not as a rubber band (brief 207): from
 * how it lay it is given a few steps of its own physics — it keeps its length, bends as
 * softly as it does and hangs — without the solids, which only the server has; what the
 * server lays for the pose once it is still takes its place. That costs the window a little
 * for every wire that moves, so it is done within a budget: a whole robot of wires moving at
 * once is carried the plain way. When the ties stand still, the wires that followed are
 * given a few more rounds to come to rest (settle).
 */
export class WireCarrier {
  private known = new Map<string, Carried>();
  private follows = true;
  /** The wires that followed their ties and have not come to rest yet. */
  private unsettled = new Set<string>();

  /** Before the wires of a pose are carried: `moving` points of wire have ties that moved — few enough for them to follow as wires? */
  begin(moving: number): void {
    this.follows = moving <= FOLLOW_POINTS;
  }

  /** True while a wire that followed its ties has not come to rest. */
  get settling(): boolean {
    return this.unsettled.size > 0;
  }

  /** One more round for the wires that have not come to rest; true when one of them moved (and so has to be drawn again). */
  settle(): boolean {
    let moved = false;
    for (const id of this.unsettled) {
      const wire = this.known.get(id);
      const follow = wire?.follow;
      if (!wire || !follow) {
        this.unsettled.delete(id);
        continue;
      }
      const lie = layChain(follow.chain, follow.pinAt, [], FOLLOW_STEPS, follow.points);
      wire.shape = follow.points = lie.points;
      moved = true;
      if (lie.moved_mm < AT_REST_MM || ++follow.rounds >= SETTLE_ROUNDS) this.unsettled.delete(id);
    }
    return moved;
  }

  /** `body`: what the wire is — given, a wire whose parts moved follows them by its physics; without it, it is carried as it lay. */
  carry(id: string, lying: Lying, thenOf: (part: string) => Stand, nowOf: (part: string) => Stand, body?: WireBody): ArrayLike<number> {
    const { pins } = lying;
    const last = this.known.get(id);
    if (last?.lying === lying && pins.every((pin, t) => last.then[t] === thenOf(pin.part) && last.now[t] === nowOf(pin.part))) return last.shape;
    const then = pins.map((pin) => thenOf(pin.part));
    const now = pins.map((pin) => nowOf(pin.part));
    const along = carried(lying, then, now);
    let shape: ArrayLike<number> = along;
    let follow: Carried['follow'];
    this.unsettled.delete(id);
    if (body && this.follows && along !== lying.points && lying.points.length >= 9) {
      // Each held point where its part has taken it; the rest from how the wire last followed, or — the first time — from how it lay, carried.
      const chain = chainOf(lying, body);
      const pinAt = pins.map(({ at }): Vec3 => [along[at * 3], along[at * 3 + 1], along[at * 3 + 2]]);
      const start = last?.lying === lying && last.follow ? last.follow.points : Float32Array.from(along);
      const points = layChain(chain, pinAt, [], FOLLOW_STEPS, start).points;
      shape = points;
      follow = { chain, pinAt, points, rounds: 0 };
      this.unsettled.add(id);
    }
    this.known.set(id, { lying, then, now, shape, follow });
    return shape;
  }

  /** Forgets the wires that are not among these any more. */
  keep(ids: { size: number; has(id: string): boolean }): void {
    for (const id of this.unsettled) if (!ids.has(id)) this.unsettled.delete(id);
    if (this.known.size <= ids.size) return;
    for (const id of this.known.keys()) if (!ids.has(id)) this.known.delete(id);
  }
}
