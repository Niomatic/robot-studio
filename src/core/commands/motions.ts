import { clampJointValue, jointOf, jointUnit } from '../joints';
import { MAX_KEYFRAMES, MAX_MOTION_SECONDS, currentPose, motionDuration, motionOf } from '../motion';
import { MAX_FLOW_LANES, MAX_FLOW_STEPS, laneOverlap } from '../flow';
import type { FlowStep, Keyframe, Motion, Project } from '../types';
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
  /** Tell a motion as a flow: what starts it, its steps, what ends it, and the code behind each. `steps: null` takes the flow away. */
  | { type: 'motion.flow'; motion: string; steps: FlowStep[] | null }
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
    if (!Number.isFinite(value)) throw new Error(`At ${at} s the value for joint ${name} must be a number.`);
    if (clampJointValue(mate.joint, value) !== value) throw new Error(`At ${at} s joint ${name} is asked to go to ${value}${jointUnit(mate.joint)}; its travel is ${min} … ${max}${jointUnit(mate.joint)}.`);
    values[mate.id] = Math.abs(value) < Number.MAX_SAFE_INTEGER / 100 ? Math.round(value * 100) / 100 : value;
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

/** One box of a flow, checked: a title, a span inside the motion, and code that really is in the project. */
function flowStep(p: Project, motion: Motion, given: FlowStep, index: number): FlowStep {
  const where = `Step ${index + 1} of the flow`;
  if (given?.kind !== 'start' && given?.kind !== 'step' && given?.kind !== 'end') throw new Error(`${where}: kind is "start" (what sets the motion off), "step" (something the robot does) or "end" (what stops it).`);
  const title = typeof given.title === 'string' ? given.title.trim() : '';
  if (!title || title.length > 60) throw new Error(`${where} needs a title of at most 60 characters, e.g. "Legs A carry, legs B step".`);
  const step: FlowStep = { kind: given.kind, title };
  if (typeof given.detail === 'string' && given.detail.trim()) step.detail = given.detail.trim().slice(0, 120);
  if (given.span !== undefined) {
    const [from, to] = (Array.isArray(given.span) ? given.span : [NaN, NaN]) as [number, number];
    const end = motionDuration(motion);
    if (given.kind !== 'step' || !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from || to > end + 1e-6) throw new Error(`${where}: span is [from, to] in seconds inside the motion (0 … ${end} s), and only a "step" has one.`);
    step.span = [moment(from), moment(to)];
  }
  if (given.lane !== undefined) {
    const lane = typeof given.lane === 'string' ? given.lane.trim() : '';
    if (given.kind !== 'step' || !lane || lane.length > 32) throw new Error(`${where}: lane is a name of at most 32 characters — what of the robot does the action, e.g. "Legs A" — and only a "step" has one.`);
    step.lane = lane;
  }
  if (given.joints !== undefined) {
    if (!Array.isArray(given.joints) || given.joints.length > 64) throw new Error(`${where}: joints is a list of at most 64 joints (ids or names) the action drives.`);
    const ids = [...new Set(given.joints.map((ref) => jointOf(p, String(ref)).id))];
    if (ids.length) step.joints = ids;
  }
  if (given.code !== undefined) {
    const { partId, path, find } = given.code ?? ({} as NonNullable<FlowStep['code']>);
    const file = p.firmware.find((f) => f.partId === partId && f.path === path);
    if (!file) throw new Error(`${where}: there is no file "${path}" on ${partId}. Files: ${p.firmware.map((f) => `${f.partId}/${f.path}`).join(', ') || 'none'}.`);
    if (typeof find !== 'string' || !find.trim() || !file.content.includes(find)) throw new Error(`${where}: the text given as code.find is not in ${partId}/${path}. Give a piece of that file exactly as it is written there — one line is enough.`);
    step.code = { partId, path, find };
  }
  return step;
}

function setFlow(p: Project, cmd: Extract<MotionCommand, { type: 'motion.flow' }>): Result {
  const motion = motionOf(p, cmd.motion);
  if (cmd.steps === null) delete motion.flow;
  else {
    if (!Array.isArray(cmd.steps) || !cmd.steps.length || cmd.steps.length > MAX_FLOW_STEPS) throw new Error(`A flow has 1 to ${MAX_FLOW_STEPS} steps.`);
    const steps = cmd.steps.map((s, i) => flowStep(p, motion, s, i));
    const lanes = new Set(steps.filter((s) => s.kind === 'step').map((s) => s.lane ?? ''));
    if (lanes.size > MAX_FLOW_LANES) throw new Error(`A flow has at most ${MAX_FLOW_LANES} lanes; this one names ${lanes.size}.`);
    const overlap = laneOverlap(steps);
    if (overlap) throw new Error(overlap);
    motion.flow = { steps };
  }
  return { ...summary(motion), flow_steps: motion.flow?.steps.length ?? 0, lanes: [...new Set((motion.flow?.steps ?? []).filter((s) => s.kind === 'step').map((s) => s.lane ?? 'Robot'))] };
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
    case 'motion.flow':
      return setFlow(p, cmd);
    case 'motion.keyframe':
      return setKeyframe(p, cmd);
    case 'motion.keyframe.remove':
      return removeKeyframe(p, cmd);
  }
}
