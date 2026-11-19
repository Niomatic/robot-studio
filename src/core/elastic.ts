/**
 * The elastic band a person holds the robot by in control mode (brief 198): a spring from a
 * point of the robot to where the mouse is, damped so that it pulls and lets go like a rubber
 * band rather than ringing. Pure — SI units, the engine's world; the engine applies the force.
 */

const G = 9.81;
/** The band holds the whole robot's weight when stretched this far, m: a soft band, as a person's pull is. */
const HOLDS_AT_M = 0.08;
/** The most it pulls, in robot weights: enough to lift and swing it, not to fling it apart. */
const MOST_WEIGHTS = 4;
/** Damping of the band, as a share of critical. */
const DAMPING = 0.6;
/** While held, the whole robot is slowed as by air, so a robot that dangles comes to rest: per second, and for turning. */
const DRAG_PER_S = 0.6;
const TURN_DRAG = 0.012;

export interface Band {
  /** Stiffness, N/m. */
  k: number;
  /** Damping at the held point, N·s/m. */
  c: number;
  /** The most it pulls, N. */
  most: number;
  /** The robot's weight, N. */
  weight: number;
  /** Drag on the robot as a whole while it is held: on moving, N·s/m, and on turning, N·m·s. */
  drag: number;
  turnDrag: number;
}

/** The band for a robot of `massKg`, held by a body that carries `heldKg` (the body and what hangs on it). */
export function bandFor(massKg: number, heldKg: number): Band {
  const mass = Math.max(massKg, 0.01);
  const k = (mass * G) / HOLDS_AT_M;
  // The point is damped against the mass it really drags: never less than a fifth of the robot, which the servos tie it to.
  const felt = Math.max(heldKg, mass * 0.2);
  return { k, c: 2 * DAMPING * Math.sqrt(k * felt), most: MOST_WEIGHTS * mass * G, weight: mass * G, drag: DRAG_PER_S * mass, turnDrag: TURN_DRAG * mass };
}

/** The force (N) the band pulls a point at `p` moving at `v` with, towards `target` (m, m/s). */
export function bandForce(band: Band, p: readonly number[], v: readonly number[], target: readonly number[]): [number, number, number] {
  const f = [0, 1, 2].map((i) => band.k * (target[i] - p[i]) - band.c * v[i]);
  const size = Math.hypot(f[0], f[1], f[2]);
  const scale = size > band.most ? band.most / size : 1;
  return [f[0] * scale, f[1] * scale, f[2] * scale];
}
