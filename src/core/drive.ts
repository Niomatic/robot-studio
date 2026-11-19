import { applyCommand } from './commands';
import { joints, restValue as rest } from './joints';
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

/**
 * The robot as it is built: a copy of the project with every joint at 0 (or as near to 0
 * as its travel allows). Physics starts from this pose, whatever pose the robot was left in.
 */
export function atRest(project: Project, lookup: ModuleLookup): Project {
  const values = Object.fromEntries(joints(project).filter((m) => m.joint.value !== rest(m.joint)).map((m) => [m.id, rest(m.joint)]));
  return Object.keys(values).length ? applyCommand(project, { type: 'joint.move', values }, lookup).project : project;
}
