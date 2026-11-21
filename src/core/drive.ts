import { applyCommand } from './commands';
import { joints, restValue as rest } from './joints';
import type { SensorReading } from './sensors';
import type { ModuleLookup, Project, Vec3 } from './types';

/**
 * The robot driven in the physics engine (brief 47): what one moment of it looks like in
 * Robot Studio's own units, and what a whole motion did. Pure — the engine itself is in
 * src/server/sim.
 */

/** One moment of the simulated robot. */
export interface DriveFrame {
  /** Seconds simulated since the drive started. */
  t: number;
  /** How far the body has moved from where the robot is modelled, mm. */
  position: Vec3;
  /** How it has turned, about the world's origin: x, y, z, w. */
  quaternion: [number, number, number, number];
  /** Where every joint really stands (degrees or mm) — which is not always where it was asked to go. */
  joints: Record<string, number>;
  /** How far the body leans from upright, degrees. */
  tilt: number;
  /** The hardest-working servo right now, in percent of its stall torque. */
  load: number;
  /** True once it has tipped over, or the simulation could not go on. */
  fell: boolean;
  /** While a person holds the robot with the mouse (brief 198): where the grabbed point is now (mm, the engine's world) and how hard the band pulls it (N), against the robot's weight (N). */
  grab?: { at: Vec3; force: number; weight: number };
  /** How it moves right now — only when it was asked for (a policy is fed it). */
  motion?: DriveMotion;
  /** Ideal sensor samples from the most recent physics step, keyed by declared sensor id. */
  sensors?: Record<string, SensorReading>;
}

/** How the simulated robot moves at one moment, as a controller on the robot would sense it. */
export interface DriveMotion {
  /** The velocity of the body's centre of mass, in the body's own frame, m/s. */
  linear: Vec3;
  /** How fast the body turns, about its own axes, rad/s. */
  angular: Vec3;
  /** How fast every joint moves, degrees (or mm) a second. */
  joints: Record<string, number>;
}

/**
 * A point of the robot held by an elastic band (brief 198): the part, the point in the robot as it is built (mm,
 * every joint at rest — the model's own pose), and where the other end of the band is (mm, the engine's world).
 */
export interface DriveGrab {
  part: string;
  point: Vec3;
  target: Vec3;
}

/** What a motion did to the robot when it was played through the physics. */
export interface MotionRun {
  seconds: number;
  /** Where the body ended up, in the robot's own directions at the start, mm. */
  forward_mm: number;
  left_mm: number;
  /** How far it turned, degrees, counter-clockwise seen from above. */
  turned_deg: number;
  /** The most it leaned on the way. */
  tilt_max_deg: number;
  /** The most any servo had to give, in percent of its stall torque. */
  peak_load_pct: number;
  fell: boolean;
  notes: string[];
}

/** Where the body went between two moments, in the robot's own directions at the first: forward and left (mm), and how far it turned (degrees, counter-clockwise seen from above). */
export function travelled(start: DriveFrame, now: DriveFrame): { seconds: number; forward_mm: number; left_mm: number; turned_deg: number } {
  // Heading: the angle of the body's own X axis on the ground.
  const heading = ([x, y, z, w]: DriveFrame['quaternion']) => Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  const h0 = heading(start.quaternion);
  const [dx, dy] = [now.position[0] - start.position[0], now.position[1] - start.position[1]];
  const turned = ((((heading(now.quaternion) - h0) * 180) / Math.PI + 540) % 360) - 180;
  return {
    seconds: Math.round((now.t - start.t) * 100) / 100,
    forward_mm: Math.round(dx * Math.cos(h0) + dy * Math.sin(h0)),
    left_mm: Math.round(-dx * Math.sin(h0) + dy * Math.cos(h0)),
    turned_deg: Math.round(turned * 10) / 10,
  };
}

/**
 * The robot as it is built: a copy of the project with every joint at 0 (or as near to 0
 * as its travel allows). Physics starts from this pose, whatever pose the robot was left in.
 */
export function atRest(project: Project, lookup: ModuleLookup): Project {
  const values = Object.fromEntries(joints(project).filter((m) => m.joint.value !== rest(m.joint)).map((m) => [m.id, rest(m.joint)]));
  return Object.keys(values).length ? applyCommand(project, { type: 'joint.move', values }, lookup).project : project;
}
