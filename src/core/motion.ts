import { joints } from './joints';
import type { Keyframe, Motion, Project } from './types';

/**
 * Motions: the robot's joints over time. A keyframe says where some joints stand at a
 * moment; between two keyframes that mention a joint it moves evenly, and before its
 * first and after its last mention it stands still.
 */

export const MAX_KEYFRAMES = 2000;
export const MAX_MOTION_SECONDS = 3600;

/** A motion by its id (MO1) or its name. */
export function motionOf(project: Project, ref: string): Motion {
  const found = project.motions.find((m) => m.id === ref) ?? project.motions.find((m) => m.name === ref);
  if (!found) throw new Error(`Motion "${ref}" does not exist. Motions: ${project.motions.map((m) => `${m.id} (${m.name})`).join(', ') || 'none — create one with set_motion'}.`);
  return found;
}

export const motionDuration = (motion: Motion): number => motion.keyframes.at(-1)?.at ?? 0;

/** The joints (mate ids) a motion moves. */
export const motionJoints = (motion: Motion): string[] => [...new Set(motion.keyframes.flatMap((k) => Object.keys(k.joints)))];

/** The keyframes that mention one joint, in order. */
const mentions = (motion: Motion, joint: string): Keyframe[] => motion.keyframes.filter((k) => k.joints[joint] !== undefined);

/** Where the motion's joints stand `t` seconds in. Joints it never mentions are not in the answer. */
export function valuesAt(motion: Motion, t: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const joint of motionJoints(motion)) {
    const frames = mentions(motion, joint);
    const next = frames.findIndex((k) => k.at > t);
    if (next === 0) out[joint] = frames[0].joints[joint];
    else if (next === -1) out[joint] = frames[frames.length - 1].joints[joint];
    else {
      const [a, b] = [frames[next - 1], frames[next]];
      out[joint] = a.joints[joint] + ((b.joints[joint] - a.joints[joint]) * (t - a.at)) / (b.at - a.at);
    }
  }
  return out;
}

/**
 * Moments worth testing: every keyframe, and between two of them often enough that no
 * joint moves more than `step` (degrees or mm) from one moment to the next.
 */
export function motionSamples(motion: Motion, step = 10): number[] {
  const times: number[] = [];
  motion.keyframes.forEach((frame, i) => {
    times.push(frame.at);
    const next = motion.keyframes[i + 1];
    if (!next) return;
    const [from, to] = [valuesAt(motion, frame.at), valuesAt(motion, next.at)];
    const furthest = Math.max(0, ...Object.keys(from).map((j) => Math.abs(to[j] - from[j])));
    const parts = Math.ceil(furthest / step);
    for (let k = 1; k < parts; k++) times.push(Math.round((frame.at + ((next.at - frame.at) * k) / parts) * 1000) / 1000);
  });
  return times;
}

/** The fastest stretch of one joint in a motion. */
export interface JointSpeed {
  joint: string;
  /** Degrees or mm per second. */
  speed: number;
  from: number;
  to: number;
}

/** For every joint the motion moves: the stretch between two keyframes where it has to move fastest. */
export function motionSpeeds(motion: Motion): JointSpeed[] {
  const out: JointSpeed[] = [];
  for (const joint of motionJoints(motion)) {
    const frames = mentions(motion, joint);
    let fastest: JointSpeed | null = null;
    for (let i = 1; i < frames.length; i++) {
      const speed = Math.abs(frames[i].joints[joint] - frames[i - 1].joints[joint]) / (frames[i].at - frames[i - 1].at);
      if (!fastest || speed > fastest.speed) fastest = { joint, speed, from: frames[i - 1].at, to: frames[i].at };
    }
    if (fastest && fastest.speed > 0) out.push(fastest);
  }
  return out;
}

/** Where every joint of the robot stands now — what "record this pose" stores. */
export const currentPose = (project: Project): Record<string, number> => Object.fromEntries(joints(project).map((m) => [m.id, m.joint.value]));

/** Motions never mention a joint that no longer exists; a keyframe left with nothing goes too. */
export function pruneMotions(project: Project): void {
  if (!project.motions.length) return;
  const alive = new Set(joints(project).map((m) => m.id));
  for (const motion of project.motions) {
    for (const frame of motion.keyframes) for (const id of Object.keys(frame.joints)) if (!alive.has(id)) delete frame.joints[id];
    motion.keyframes = motion.keyframes.filter((k) => Object.keys(k.joints).length);
    for (const step of motion.flow?.steps ?? []) {
      if (!step.joints) continue;
      step.joints = step.joints.filter((id) => alive.has(id));
      if (!step.joints.length) delete step.joints;
    }
  }
}
