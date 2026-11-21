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
export const restValue = (joint: Joint): number => clampJointValue(joint, 0);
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

export const jointUnit = (joint: Pick<Joint, 'type'>): string => (joint.type === 'prismatic' ? ' mm' : '°');

export const clampJointValue = (joint: Joint, value: number): number =>
  joint.type === 'continuous' ? value : Math.min(joint.max, Math.max(joint.min, value));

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
 * What forward kinematics needs to know of a robot, worked out once by whoever asks for many
 * poses of it: its parts by id, its joints, and what each joint carries. It is good for as
 * long as the project's parts and mates are the ones it was made from.
 */
export interface Kinematics {
  readonly parts: ReadonlyMap<string, PartInstance>;
  readonly joints: readonly JointMate[];
  /** The parts joint number `n` carries — what `movingParts` says of it, in the same order. */
  carried(n: number): readonly string[];
  /** The joints (their numbers, ascending) that carry a part. */
  carriers(partId: string): readonly number[];
  /**
   * Every joint comes after the joints that carry the part it turns on (the usual case: a limb is mated from the body
   * outwards). Then where that part stands in the end is where it stood when the joint was worked out.
   */
  readonly ordered: boolean;
}

const NO_JOINTS: readonly number[] = [];

export function kinematics(project: Pick<Project, 'parts' | 'mates'>): Kinematics {
  const all = project.mates.filter((m): m is JointMate => !!m.joint);
  // Part → the parts mated onto it, in the order of the mates: what `attachedParts` walks, without reading every mate for every part.
  const onto = new Map<string, string[]>();
  for (const m of project.mates) {
    const list = onto.get(m.a.partId);
    if (list) list.push(m.b.partId);
    else onto.set(m.a.partId, [m.b.partId]);
  }
  const carried: string[][] = [];
  const carriedBy = (n: number): string[] => {
    if (carried[n]) return carried[n];
    const out = [all[n].b.partId];
    const seen = new Set(out);
    for (let i = 0; i < out.length; i++) {
      for (const id of onto.get(out[i]) ?? []) {
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(id);
      }
    }
    return (carried[n] = out);
  };
  // Asked for by whoever works a pose out from the one before; a single pose never needs them.
  let carriers: Map<string, number[]> | null = null;
  const carriersOf = (): Map<string, number[]> => {
    if (carriers) return carriers;
    carriers = new Map();
    for (let n = 0; n < all.length; n++) {
      for (const id of carriedBy(n)) {
        const list = carriers.get(id);
        if (list) list.push(n);
        else carriers.set(id, [n]);
      }
    }
    return carriers;
  };
  let ordered: boolean | null = null;
  return {
    parts: new Map(project.parts.map((p) => [p.id, p])),
    joints: all,
    carried: carriedBy,
    carriers: (partId) => carriersOf().get(partId) ?? NO_JOINTS,
    get ordered() {
      return (ordered ??= all.every((mate, n) => (carriersOf().get(mate.a.partId) ?? NO_JOINTS).every((k) => k < n)));
    },
  };
}

/** A pose that was worked out, to work the next one out from: the joint values it was for, and where it put the parts it moved. */
export interface Posed {
  values: Record<string, number>;
  poses: Map<string, Pose>;
}

/** Takes these joints (their numbers, ascending) to their values, one after the other: every part each carries — of `only`, when given — is moved on from where `poses` or the project has it. */
function turn(kin: Kinematics, lookup: ModuleLookup, values: Record<string, number>, poses: Map<string, Pose>, order: Iterable<number>, only?: ReadonlySet<string>): void {
  for (const n of order) {
    const mate = kin.joints[n];
    const target = values[mate.id];
    if (target === undefined || target === mate.joint.value) continue;
    const a = kin.parts.get(mate.a.partId);
    const by = mate.joint.type === 'continuous' ? target % 360 - mate.joint.value % 360 : target - mate.joint.value;
    const delta = a && jointStep(mate, by, poses.get(a.id) ?? a, lookup, a.moduleId);
    if (!delta) continue;
    for (const id of kin.carried(n)) {
      if (only && !only.has(id)) continue;
      const pose = poses.get(id) ?? kin.parts.get(id);
      if (pose) poses.set(id, decomposePose(delta.clone().multiply(poseMatrix(pose.position, pose.rotation))));
    }
  }
}

/**
 * Where the parts stand that a pose moves: only those, by part id — every other part stands
 * where the project has it. The joints named in `values` (by mate id) stand at those values,
 * the others stay as they are.
 *
 * `before` is the last answer for the same robot. Then only what the joints that changed
 * since carry is worked out again, and every other part keeps the very object it had: who
 * shows the pose can tell what moved by comparing objects, and a robot of thousands of parts
 * that moves one leg costs that leg.
 */
export function posedParts(project: Pick<Project, 'parts' | 'mates'>, lookup: ModuleLookup, values: Record<string, number>, kin: Kinematics = kinematics(project), before?: Posed): Map<string, Pose> {
  if (before && kin.ordered) {
    if (before.values === values) return before.poses;
    const dirty = new Set<string>();
    kin.joints.forEach((mate, n) => {
      if ((values[mate.id] ?? mate.joint.value) !== (before.values[mate.id] ?? mate.joint.value)) for (const id of kin.carried(n)) dirty.add(id);
    });
    if (!dirty.size) return before.poses;
    // A joint that did not change still has to be gone through where it carries a part that is worked out again.
    const again = new Set<number>();
    const poses = new Map(before.poses);
    for (const id of dirty) {
      poses.delete(id);
      for (const n of kin.carriers(id)) again.add(n);
    }
    turn(kin, lookup, values, poses, [...again].sort((x, y) => x - y), dirty);
    return poses;
  }
  const poses = new Map<string, Pose>();
  turn(kin, lookup, values, poses, kin.joints.keys());
  return poses;
}

/**
 * Where every part is when the given joints (by mate id) stand at the given values and
 * the others stay as they are. Nothing is stored: this is forward kinematics over the
 * tree of mates, used to preview a pose, to play a motion and to test a joint's travel.
 */
export function poseAt(project: Project, lookup: ModuleLookup, values: Record<string, number>, kin: Kinematics = kinematics(project)): Map<string, Pose> {
  const poses = new Map<string, Pose>(project.parts.map((p) => [p.id, { position: p.position, rotation: p.rotation }]));
  for (const [id, pose] of posedParts(project, lookup, values, kin)) poses.set(id, pose);
  return poses;
}

/** Values to test across a joint's travel: both ends, where it stands now, and steps in between. */
export function travelSamples(joint: Joint, stepSize: number): number[] {
  if (joint.type === 'continuous') {
    const count = Math.ceil(360 / stepSize);
    return Array.from({ length: count + 1 }, (_, i) => joint.value + (i - Math.floor(count / 2)) * 360 / count);
  }
  const out = new Set<number>([joint.min, joint.max, joint.value]);
  const count = Math.max(1, Math.ceil((joint.max - joint.min) / stepSize));
  for (let i = 1; i < count; i++) out.add(Math.round((joint.min + ((joint.max - joint.min) * i) / count) * 100) / 100);
  return [...out].filter((v) => v >= joint.min && v <= joint.max).sort((a, b) => a - b);
}
