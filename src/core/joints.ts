import { Matrix4 } from 'three';
import { attachedParts } from './commands/shared';
import { portWorld } from './mate';
import { DEG2RAD, decomposePose, poseMatrix, v3 } from './math';
import type { Joint, Mate, ModuleLookup, PartInstance, Project } from './types';

/**
 * Joints: a mate that keeps one freedom. Part `b` (with everything mated onto it) turns
 * about the axis of part `a`'s port, or slides along it. The value is measured from the
 * pose the mate was made in; positive turns follow the right-hand rule about that axis.
 */

export type Pose = Pick<PartInstance, 'position' | 'rotation'>;
export type JointMate = Mate & { joint: Joint };

export const joints = (project: Project): JointMate[] => project.mates.filter((m): m is JointMate => !!m.joint);

/** Where a joint stands in the pose the robot is built in: 0, or as near to 0 as its travel allows. */
export const restValue = (joint: Joint): number => Math.min(joint.max, Math.max(joint.min, 0));
/** Every joint at rest, by mate id: the pose the robot is built in. */
export const restValues = (project: Project): Record<string, number> => Object.fromEntries(joints(project).map((m) => [m.id, restValue(m.joint)]));

/** Groups of parts that move as one — connected through mates that are not joints: each part's id → the leader of its group. */
export function rigidGroups(project: Project): Map<string, string> {
  const leader = new Map(project.parts.map((p) => [p.id, p.id]));
  const find = (id: string): string => {
    let root = id;
    while (leader.get(root) !== root) root = leader.get(root)!;
    leader.set(id, root);
    return root;
  };
  for (const m of project.mates) if (!m.joint && leader.has(m.a.partId) && leader.has(m.b.partId)) leader.set(find(m.b.partId), find(m.a.partId));
  return new Map(project.parts.map((p) => [p.id, find(p.id)]));
}

/** A joint by its mate id (MT4) or by its name. */
export function jointOf(project: Project, ref: string): JointMate {
  const all = joints(project);
  const found = all.find((m) => m.id === ref) ?? all.find((m) => m.joint.name === ref);
  if (!found) throw new Error(`Joint "${ref}" does not exist. Joints: ${all.map((m) => `${m.id} (${m.joint.name})`).join(', ') || 'none — turn a mate into one with set_joint'}.`);
  return found;
}

/** Everything that moves when the joint moves: part b and what is mated onto it, further joints included. */
export const movingParts = (project: Project, mate: Mate): string[] => [mate.b.partId, ...attachedParts(project, mate.b.partId)];

export const jointUnit = (joint: Joint): string => (joint.type === 'revolute' ? '°' : ' mm');

/** A joint, away from rest, that moves one of two parts that meet: the pose it gives is part of why they meet. */
export interface PosedJoint {
  joint: string;
  name: string;
  value: number;
  rest: number;
  unit: string;
  /** Which of the two parts it moves. */
  part: string;
}

/**
 * The joints other than `except` that stand away from rest and move exactly one of parts a and b. A clash found
 * while `except` is moved through its travel happens in the pose they give, and may not happen in the pose the
 * robot is built in. A joint that moves both parts moves them together and changes nothing between them.
 */
export function posedBetween(project: Project, except: string, a: string, b: string): PosedJoint[] {
  return joints(project).flatMap((mate) => {
    const rest = restValue(mate.joint);
    if (mate.id === except || mate.joint.value === rest) return [];
    const moving = new Set(movingParts(project, mate));
    if (moving.has(a) === moving.has(b)) return [];
    return [{ joint: mate.id, name: mate.joint.name, value: mate.joint.value, rest, unit: jointUnit(mate.joint), part: moving.has(a) ? a : b }];
  });
}

/** The rigid move that takes the joint `by` further (degrees or mm) about / along its axis as it lies now. */
export function jointStep(mate: JointMate, by: number, aPose: Pose, lookup: ModuleLookup, aModule: string): Matrix4 | null {
  const port = lookup(aModule)?.ports?.find((x) => x.id === mate.a.portId);
  if (!port) return null;
  const { position, axis } = portWorld(aPose, port);
  const direction = v3(axis).normalize();
  if (mate.joint.type === 'prismatic') return new Matrix4().makeTranslation(direction.x * by, direction.y * by, direction.z * by);
  return new Matrix4()
    .makeTranslation(position[0], position[1], position[2])
    .multiply(new Matrix4().makeRotationAxis(direction, by * DEG2RAD))
    .multiply(new Matrix4().makeTranslation(-position[0], -position[1], -position[2]));
}

/**
 * Where every part is when the given joints (by mate id) stand at the given values and
 * the others stay as they are. Nothing is stored: this is forward kinematics over the
 * tree of mates, used to preview a pose, to play a motion and to test a joint's travel.
 */
export function poseAt(project: Project, lookup: ModuleLookup, values: Record<string, number>): Map<string, Pose> {
  const poses = new Map<string, Pose>(project.parts.map((p) => [p.id, { position: p.position, rotation: p.rotation }]));
  const moduleOf = new Map(project.parts.map((p) => [p.id, p.moduleId]));
  for (const mate of joints(project)) {
    const target = values[mate.id];
    if (target === undefined || target === mate.joint.value) continue;
    const aPose = poses.get(mate.a.partId);
    const delta = aPose && jointStep(mate, target - mate.joint.value, aPose, lookup, moduleOf.get(mate.a.partId)!);
    if (!delta) continue;
    for (const id of movingParts(project, mate)) {
      const pose = poses.get(id);
      if (pose) poses.set(id, decomposePose(delta.clone().multiply(poseMatrix(pose.position, pose.rotation))));
    }
  }
  return poses;
}

/** Values to test across a joint's travel: both ends, where it stands now, and steps in between. */
export function travelSamples(joint: Joint, stepSize: number): number[] {
  const out = new Set<number>([joint.min, joint.max, joint.value]);
  const count = Math.max(1, Math.ceil((joint.max - joint.min) / stepSize));
  for (let i = 1; i < count; i++) out.add(Math.round((joint.min + ((joint.max - joint.min) * i) / count) * 100) / 100);
  return [...out].filter((v) => v >= joint.min && v <= joint.max).sort((a, b) => a - b);
}
