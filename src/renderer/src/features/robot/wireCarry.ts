import { Vector3 } from 'three';
import type { Pose } from '@core/joints';
import { poseMatrix } from '@core/math';

/** A wire as the server laid it: its points (flat xyz), and which of them each tie holds, with the part that tie is on. `key` names what that shape depends on: the server sends a wire again only when it has another. */
export interface Lying {
  key?: string;
  points: number[];
  pins: { at: number; part: string }[];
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

/** What a wire was last carried from and to, and what came of it. */
interface Carried {
  lying: Lying;
  then: Stand[];
  now: Stand[];
  shape: number[];
}

/**
 * Carries wires and remembers each answer: a wire whose shape and whose parts are the very
 * objects they were — where they stood, where they stand — gets the list it got before, so
 * a robot that moves one leg carries the wires of that leg and whoever draws the others
 * sees that they did not change.
 */
export class WireCarrier {
  private known = new Map<string, Carried>();

  carry(id: string, lying: Lying, thenOf: (part: string) => Stand, nowOf: (part: string) => Stand): number[] {
    const { pins } = lying;
    const last = this.known.get(id);
    if (last?.lying === lying && pins.every((pin, t) => last.then[t] === thenOf(pin.part) && last.now[t] === nowOf(pin.part))) return last.shape;
    const then = pins.map((pin) => thenOf(pin.part));
    const now = pins.map((pin) => nowOf(pin.part));
    const shape = carried(lying, then, now);
    this.known.set(id, { lying, then, now, shape });
    return shape;
  }

  /** Forgets the wires that are not among these any more. */
  keep(ids: { size: number; has(id: string): boolean }): void {
    if (this.known.size <= ids.size) return;
    for (const id of this.known.keys()) if (!ids.has(id)) this.known.delete(id);
  }
}
