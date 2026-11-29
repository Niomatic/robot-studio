import { clampJointValue, jointOf, jointUnit, movingParts, poseAt } from '../joints';
import { roundVec } from '../math';
import { travelPerRev } from '../transmission';
import type { Joint, JointType, ModuleLookup, Project } from '../types';
import { partOf } from './shared';

/** Commands on joints: mates that keep one freedom. */
export type JointCommand =
  /** Turn a mate into a joint, change its limits, or (`joint: null`) make it rigid again. */
  | { type: 'joint.define'; mateId: string; requireRigid?: true; joint: { type?: JointType; name?: string; min?: number; max?: number; actuator?: string | null; transmission?: string | null } | null }
  /** Put joints (by mate id or name) at new values — a pose. The parts beyond each joint move with it. */
  | { type: 'joint.move'; values: Record<string, number> };

type Result = Record<string, unknown>;

const TYPES: JointType[] = ['revolute', 'prismatic', 'continuous'];

function define(p: Project, cmd: Extract<JointCommand, { type: 'joint.define' }>, lookup: ModuleLookup): Result {
  const mate = p.mates.find((m) => m.id === cmd.mateId);
  if (!mate) throw new Error(`Mate "${cmd.mateId}" does not exist. Mates: ${p.mates.map((m) => m.id).join(', ') || 'none'}.`);
  if (cmd.requireRigid && mate.joint) throw new Error(`Mate "${cmd.mateId}" already has a joint.`);
  if (cmd.joint === null) {
    delete mate.joint;
    return { mateId: mate.id, joint: null };
  }
  const { min, max } = cmd.joint;
  const type = cmd.joint.type ?? mate.joint?.type ?? 'revolute';
  if (!TYPES.includes(type)) throw new Error(`Joint type must be one of ${TYPES.join(', ')}.`);
  const value = mate.joint?.value ?? 0;
  const name = cmd.joint.name?.trim() || mate.joint?.name || `${mate.b.partId} on ${mate.a.partId}`;
  if (p.mates.some((m) => m.id !== mate.id && m.joint?.name === name)) throw new Error(`Another joint is already called "${name}".`);
  const actuator = cmd.joint.actuator === null ? undefined : (cmd.joint.actuator ?? mate.joint?.actuator);
  if (actuator !== undefined) partOf(p, actuator);
  // A transmission kept from before goes when the joint stops being a slide; one asked for on a turning joint is refused.
  const transmission = cmd.joint.transmission === null || (type !== 'prismatic' && cmd.joint.transmission === undefined) ? undefined : (cmd.joint.transmission ?? mate.joint?.transmission);
  if (transmission !== undefined) {
    if (type !== 'prismatic') throw new Error('Only a slide (prismatic joint) has a transmission: a turning joint turns with its motor.');
    if (!travelPerRev(lookup(partOf(p, transmission).moduleId))) throw new Error(`${transmission} cannot drive a slide: its module states no travel per turn (travel_per_rev_mm of a timing pulley, lead_mm of a lead screw).`);
  }
  const driver = { ...(actuator ? { actuator } : {}), ...(transmission ? { transmission } : {}) };
  let joint: Joint;
  if (type === 'continuous') {
    if (min !== undefined || max !== undefined) throw new Error('A continuous joint has no min or max.');
    joint = { type, name, value, ...driver };
  } else {
    if (min === undefined || max === undefined || !Number.isFinite(min) || !Number.isFinite(max) || min > max) throw new Error('min and max must be numbers with min ≤ max.');
    if (value < min || value > max) throw new Error(`The joint stands at ${value}${jointUnit({ type })} now, which is outside ${min} … ${max}. Its travel is measured from the pose the mate was made in (0), so the limits must include ${value}.`);
    joint = { type, name, min, max, value, ...driver };
  }
  mate.joint = joint;
  return { mateId: mate.id, joint, moves: movingParts(p, mate) };
}

function move(p: Project, cmd: Extract<JointCommand, { type: 'joint.move' }>, lookup: ModuleLookup): Result {
  const targets: Record<string, number> = {};
  for (const [ref, value] of Object.entries(cmd.values)) {
    const mate = jointOf(p, ref);
    const { min, max, name } = mate.joint;
    if (!Number.isFinite(value)) throw new Error(`The value for joint ${name} must be a number.`);
    if (clampJointValue(mate.joint, value) !== value) throw new Error(`Joint ${name} (${mate.id}) cannot go to ${value}${jointUnit(mate.joint)}: its travel is ${min} … ${max}${jointUnit(mate.joint)}.`);
    targets[mate.id] = value;
  }
  if (!Object.keys(targets).length) throw new Error('No joint values given.');
  const poses = poseAt(p, lookup, targets);
  const moved: string[] = [];
  for (const part of p.parts) {
    const pose = poses.get(part.id)!;
    if (pose.position.every((n, i) => n === part.position[i]) && pose.rotation.every((n, i) => n === part.rotation[i])) continue;
    part.position = roundVec(pose.position);
    part.rotation = roundVec(pose.rotation);
    moved.push(part.id);
  }
  for (const mate of p.mates) if (mate.joint && targets[mate.id] !== undefined) mate.joint.value = targets[mate.id];
  return { joints: targets, moved };
}

export function applyJointCommand(p: Project, cmd: JointCommand, lookup: ModuleLookup): Result {
  return cmd.type === 'joint.define' ? define(p, cmd, lookup) : move(p, cmd, lookup);
}
