import { jointOf, jointUnit } from '../joints';
import { MAX_KEYFRAMES, MAX_MOTION_SECONDS, currentPose, motionDuration, motionOf } from '../motion';
import type { Keyframe, Motion, Project } from '../types';
import { nextSeqId } from './shared';

/** A keyframe as it is given: joints by id or by name. */
export interface KeyframeInput {
  at: number;
  joints: Record<string, number>;
}

/** Commands on motions: the robot's joints over time. */
export type MotionCommand =
  /** Create a motion (no `id`), or change one: its name, whether it repeats, or all of its keyframes at once. */
  | { type: 'motion.set'; id?: string; name?: string; loop?: boolean; keyframes?: KeyframeInput[] }
  | { type: 'motion.remove'; id: string }
  /** Put a keyframe at a time (replacing one that is there). Without `joints` it records where every joint stands now. */
  | { type: 'motion.keyframe'; motion: string; at: number; joints?: Record<string, number> }
  | { type: 'motion.keyframe.remove'; motion: string; at: number };

type Result = Record<string, unknown>;

/** Times are kept to the millisecond, so "the keyframe at 0.4 s" is always found again. */
const moment = (at: number): number => {
  if (!Number.isFinite(at) || at < 0 || at > MAX_MOTION_SECONDS) throw new Error(`A keyframe's time must be between 0 and ${MAX_MOTION_SECONDS} seconds.`);
  return Math.round(at * 1000) / 1000;
};

/** One keyframe, checked: joints resolved to their ids, every value inside its joint's travel. */
function keyframe(p: Project, input: KeyframeInput): Keyframe {
  const at = moment(input.at);
  const values: Record<string, number> = {};
  for (const [ref, value] of Object.entries(input.joints ?? {})) {
    const mate = jointOf(p, ref);
    const { min, max, name } = mate.joint;
    if (!Number.isFinite(value) || value < min || value > max) throw new Error(`At ${at} s joint ${name} is asked to go to ${value}${jointUnit(mate.joint)}; its travel is ${min} … ${max}${jointUnit(mate.joint)}.`);
    values[mate.id] = Math.round(value * 100) / 100;
  }
  if (!Object.keys(values).length) throw new Error(`The keyframe at ${at} s moves no joint.`);
  return { at, joints: values };
}

/** Keyframes in order of time; a later one given for the same moment replaces the earlier. */
function ordered(frames: Keyframe[]): Keyframe[] {
  const byTime = new Map(frames.map((k) => [k.at, k]));
  if (byTime.size > MAX_KEYFRAMES) throw new Error(`A motion holds at most ${MAX_KEYFRAMES} keyframes.`);
  return [...byTime.values()].sort((a, b) => a.at - b.at);
}

const summary = (m: Motion): Result => ({ id: m.id, name: m.name, loop: m.loop, duration_s: motionDuration(m), keyframes: m.keyframes.length });

function set(p: Project, cmd: Extract<MotionCommand, { type: 'motion.set' }>): Result {
  const existing = cmd.id === undefined ? undefined : motionOf(p, cmd.id);
  const name = cmd.name?.trim() || existing?.name;
  if (!name) throw new Error('A new motion needs a name, e.g. "Walk forward".');
  if (p.motions.some((m) => m !== existing && m.name === name)) throw new Error(`Another motion is already called "${name}".`);
  const motion: Motion = existing ?? { id: nextSeqId(p.motions, 'MO'), name, loop: false, keyframes: [] };
  motion.name = name;
  if (cmd.loop !== undefined) motion.loop = !!cmd.loop;
  if (cmd.keyframes !== undefined) {
    if (!Array.isArray(cmd.keyframes)) throw new Error('keyframes must be a list of { at, joints }.');
    motion.keyframes = ordered(cmd.keyframes.map((k) => keyframe(p, k)));
  }
  if (!existing) p.motions.push(motion);
  return summary(motion);
}

function remove(p: Project, cmd: Extract<MotionCommand, { type: 'motion.remove' }>): Result {
  const motion = motionOf(p, cmd.id);
  p.motions = p.motions.filter((m) => m !== motion);
  return { removed: motion.id, name: motion.name };
}

function setKeyframe(p: Project, cmd: Extract<MotionCommand, { type: 'motion.keyframe' }>): Result {
  const motion = motionOf(p, cmd.motion);
  const frame = keyframe(p, { at: cmd.at, joints: cmd.joints ?? currentPose(p) });
  motion.keyframes = ordered([...motion.keyframes, frame]);
  return { ...summary(motion), at: frame.at, recorded: cmd.joints === undefined };
}

function removeKeyframe(p: Project, cmd: Extract<MotionCommand, { type: 'motion.keyframe.remove' }>): Result {
  const motion = motionOf(p, cmd.motion);
  const at = moment(cmd.at);
  if (!motion.keyframes.some((k) => k.at === at)) throw new Error(`Motion ${motion.name} has no keyframe at ${at} s. Its keyframes are at ${motion.keyframes.map((k) => k.at).join(', ') || '(none)'} s.`);
  motion.keyframes = motion.keyframes.filter((k) => k.at !== at);
  return summary(motion);
}

export function applyMotionCommand(p: Project, cmd: MotionCommand): Result {
  switch (cmd.type) {
    case 'motion.set':
      return set(p, cmd);
    case 'motion.remove':
      return remove(p, cmd);
    case 'motion.keyframe':
      return setKeyframe(p, cmd);
    case 'motion.keyframe.remove':
      return removeKeyframe(p, cmd);
  }
}
