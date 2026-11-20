/**
 * Playing a policy on the robot (package AI3): what the policy is fed at each call, made from where the simulated
 * robot is and how it moves, and where its answer sends the joints. Pure — the engine that moves the robot and the
 * runtime that calls the model are the server's. A policy speaks in radians, metres and seconds, with every joint at
 * zero in the pose the robot is built in; Robot Studio's joints are in degrees and millimetres, wherever they rest.
 */
import type { DriveFrame, DriveMotion } from '../drive';
import { joints, restValue } from '../joints';
import type { Project, Vec3 } from '../types';
import type { AiModel } from './types';
import { INPUT_ROLE_INFO, matchJoints, wiredJoints, type PolicyWiring, type WiredTensor, type WiringInputRole } from './wiring';

/** The velocity a walking policy is told to move at: forward and to its left, m/s, and turning counter-clockwise, rad/s. */
export interface PolicyCommand {
  forward_m_s: number;
  left_m_s: number;
  turn_rad_s: number;
}
export const NO_COMMAND: PolicyCommand = { forward_m_s: 0, left_m_s: 0, turn_rad_s: 0 };

/** One joint as a policy and the robot each see it. */
interface WiredJoint {
  /** The mate's id. */
  id: string;
  /** Where it rests (degrees or mm): the policy's zero. */
  rest: number;
  /** What one of the policy's units (rad, m) is in the joint's own (degrees, mm). */
  per: number;
}

/** Everything worked out once before a policy is played: its wiring held to this robot. */
export interface PolicyPlan {
  wiring: PolicyWiring;
  /** Seconds between two calls. */
  step_s: number;
  joints: Record<string, WiredJoint>;
  /** The output that says where the joints go. */
  target: WiredTensor<string>;
}

const DEG = 180 / Math.PI;

/**
 * Holds a model's wiring to the robot it is to move. Throws, in words, why it cannot be played: no wiring, an input
 * Robot Studio cannot make, joints that are not this robot's, no output that moves a joint.
 */
export function planPolicy(project: Project, model: AiModel): PolicyPlan {
  const wiring = model.wiring;
  if (!wiring) throw new Error(`${model.name} has no wiring: Robot Studio does not know what its inputs and outputs are. A policy exported by Isaac Lab (leapp export) has a .yaml beside its .onnx that says so — bring the whole folder in.`);
  const unknown = wiring.inputs.filter((t) => t.role === 'unknown');
  if (unknown.length) throw new Error(`${model.name} reads ${unknown.map((t) => `"${t.name}"${t.kind ? ` (${t.kind})` : ''}`).join(', ')}, which Robot Studio cannot give it from the simulated robot.`);
  const target = wiring.outputs.find((t) => t.role === 'joint_position_target');
  if (!target?.elements?.length) throw new Error(`${model.name} has no output that says where the joints should go (a joint position target with its joints named).`);
  for (const t of wiring.inputs) if ((t.role === 'joint_position' || t.role === 'joint_velocity') && !t.elements?.length) throw new Error(`The wiring of ${model.name} does not name the joints of "${t.name}".`);
  const fed = new Set(wiring.feedback.map((f) => f.to));
  for (const t of wiring.inputs) if (t.role === 'feedback' && !fed.has(t.name)) throw new Error(`The wiring of ${model.name} does not say which output "${t.name}" is fed back from.`);

  const names = wiredJoints(wiring);
  const { joints: found, missing } = matchJoints(project, names);
  if (missing.length) {
    const has = joints(project).map((m) => m.joint.name);
    throw new Error(`${model.name} moves ${names.length} joints, ${missing.length} of which ${missing.length === 1 ? 'is' : 'are'} no joint of this robot: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ' …' : ''}. This robot's joints: ${has.slice(0, 24).join(', ') || 'none'}${has.length > 24 ? ' …' : ''}. A policy is played on the robot it was trained for.`);
  }
  const byId = new Map(joints(project).map((m) => [m.id, m]));
  const wired = Object.fromEntries(
    names.map((name) => {
      const mate = byId.get(found[name]!)!;
      return [name, { id: mate.id, rest: restValue(mate.joint), per: mate.joint.type === 'prismatic' ? 1000 : DEG } satisfies WiredJoint];
    }),
  );
  return { wiring, step_s: 1 / wiring.rate_Hz, joints: wired, target };
}

/** A value picked by what an element is called; `fallback` by its place when the name says nothing. */
const pick = (names: Record<string, number>, element: string, fallback: number): number => names[element.toLowerCase()] ?? fallback;

/** One input of the policy, from the robot as it is now. */
function input(plan: PolicyPlan, t: WiredTensor<WiringInputRole>, frame: DriveFrame, motion: DriveMotion, command: PolicyCommand, fed: Record<string, number[]>): number[] {
  const elements = t.elements ?? [];
  const vector = (v: Vec3) => (elements.length ? elements : ['x', 'y', 'z']).map((e, i) => pick({ x: v[0], y: v[1], z: v[2] }, e, v[i] ?? 0));
  switch (t.role) {
    case 'base_linear_velocity':
      return vector(motion.linear);
    case 'base_angular_velocity':
      return vector(motion.angular);
    case 'base_rotation': {
      const [x, y, z, w] = frame.quaternion;
      return (elements.length ? elements : ['qx', 'qy', 'qz', 'qw']).map((e, i) => pick({ qx: x, qy: y, qz: z, qw: w, x, y, z, w }, e, [x, y, z, w][i] ?? 0));
    }
    case 'command_velocity': {
      const c = [command.forward_m_s, command.left_m_s, command.turn_rad_s];
      return (elements.length ? elements : ['lin_vel_x', 'lin_vel_y', 'ang_vel_z']).map((e, i) => pick({ lin_vel_x: c[0]!, lin_vel_y: c[1]!, ang_vel_z: c[2]! }, e, c[i] ?? 0));
    }
    case 'joint_position':
      return elements.map((e) => ((frame.joints[plan.joints[e]!.id] ?? plan.joints[e]!.rest) - plan.joints[e]!.rest) / plan.joints[e]!.per);
    case 'joint_velocity':
      return elements.map((e) => (motion.joints[plan.joints[e]!.id] ?? 0) / plan.joints[e]!.per);
    case 'feedback':
      return fed[t.name] ?? [];
    default:
      throw new Error(`Robot Studio cannot make "${t.name}" (${INPUT_ROLE_INFO[t.role]}).`);
  }
}

/** What the policy is fed at this call: every input by its name. `fed`: what was fed back from the call before. */
export function observe(plan: PolicyPlan, frame: DriveFrame, motion: DriveMotion, command: PolicyCommand, fed: Record<string, number[]>): Record<string, number[]> {
  return Object.fromEntries(plan.wiring.inputs.map((t) => [t.name, input(plan, t, frame, motion, command, fed)]));
}

/** What the policy's answer means: where every joint is sent (degrees or mm), and what is fed back at the next call. */
export function act(plan: PolicyPlan, outputs: Record<string, number[]>): { targets: Record<string, number>; fed: Record<string, number[]> } {
  const out = outputs[plan.target.name];
  const names = plan.target.elements!;
  if (!out || out.length < names.length || !out.slice(0, names.length).every(Number.isFinite)) throw new Error(`The policy's answer "${plan.target.name}" is not ${names.length} numbers: it cannot move the joints.`);
  const targets = Object.fromEntries(names.map((name, i) => [plan.joints[name]!.id, plan.joints[name]!.rest + out[i]! * plan.joints[name]!.per]));
  const fed = Object.fromEntries(plan.wiring.feedback.filter((f) => outputs[f.from]).map((f) => [f.to, outputs[f.from]!]));
  return { targets, fed };
}

/** What a fed-back input starts from when nothing says: zeros, as many as the output it is fed from has. */
export function emptyFeedback(plan: PolicyPlan, sizes: Record<string, number>): Record<string, number[]> {
  return Object.fromEntries(plan.wiring.feedback.map((f) => [f.to, new Array<number>(sizes[f.to] ?? 0).fill(0)]));
}
