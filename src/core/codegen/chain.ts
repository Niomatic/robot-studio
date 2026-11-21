import { kinematics, poseAt, restValue, restValues } from '../joints';
import { portWorld } from '../mate';
import { poseMatrix, round, roundVec, v3 } from '../math';
import { limbTip } from '../motionTrace';
import type { JointType, ModuleLookup, Project, Vec3 } from '../types';

/**
 * The robot's joints as a kinematic tree, in the pose it is built in (every joint at rest): which joint each
 * hangs on, where its axis is from that joint's, and which way it points. With it a program works out where any
 * part of the robot is from the joint values alone:  T(joint) = T(parent) · move(origin) · turn(axis, value − rest).
 *
 * The simulators' robot description (core/robotModel, package L2) tells the same robot another way: in SI, as bodies
 * with mass and shapes, in the pose it is written in. This is the firmware's: millimetres and degrees, joints only, at
 * rest. Both stand on core/joints, and a test holds the two trees to each other.
 */

export interface ChainJoint {
  /** Mate id: the joint's id everywhere in Robot Studio. */
  id: string;
  name: string;
  type: JointType;
  min?: number;
  max?: number;
  /** Where it stands in the pose the robot is built in (0, or as near to 0 as its travel allows). */
  rest: number;
  /** The joint it hangs on, by its number; -1 when it hangs on the body. */
  parent: number;
  /** Its axis point in the robot's frame, at rest, mm. */
  point: Vec3;
  /** That point from its parent joint's point (from the robot's origin when it hangs on the body), mm, at rest. */
  origin: Vec3;
  /** Its axis in the robot's frame, at rest. */
  axis: Vec3;
  /** The part that drives it. */
  actuator?: string;
}

export interface ChainLimb {
  name: string;
  /** Its joints by number, from the body outward. */
  joints: number[];
  /** The far end of what its last joint carries, from that joint's point, mm, at rest. */
  tip: Vec3;
  /** Its link lengths, mm: the shortest distance from each joint's axis to the next one's, and from the last axis to the tip. */
  lengths: number[];
}

export interface Chain {
  joints: ChainJoint[];
  limbs: ChainLimb[];
  /** What could not be worked out. */
  notes: string[];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** How far a point is from an axis (a line through `on` along the unit vector `axis`). */
function fromAxis(point: Vec3, on: Vec3, axis: Vec3): number {
  const d = sub(point, on);
  const along = dot(d, axis);
  return Math.hypot(d[0] - along * axis[0], d[1] - along * axis[1], d[2] - along * axis[2]);
}

/**
 * The length of the link between two joints: the shortest distance between their axes — what a kinematics
 * formula calls the link length, and what does not depend on where along its axis a joint's point was put.
 */
function betweenAxes(p1: Vec3, a1: Vec3, p2: Vec3, a2: Vec3): number {
  const normal = cross(a1, a2);
  const size = Math.hypot(...normal);
  return size < 1e-6 ? fromAxis(p2, p1, a1) : Math.abs(dot(sub(p2, p1), normal)) / size;
}

/** The words every name starts with: "L1 coxa", "L1 femur" → "L1". */
function commonPrefix(names: string[]): string {
  if (names.length < 2) return '';
  const words = names.map((n) => n.trim().split(/\s+/));
  const out: string[] = [];
  for (let i = 0; i < words[0].length - 1; i++) {
    if (!words.every((w) => w.length > i + 1 && w[i] === words[0][i])) break;
    out.push(words[0][i]);
  }
  return out.join(' ');
}

export function kinematicChain(project: Project, lookup: ModuleLookup): Chain {
  const notes: string[] = [];
  const poses = poseAt(project, lookup, restValues(project));
  // The robot at rest: what the tree and the limbs' tips are read from.
  const rest = { parts: project.parts.map((p) => ({ ...p, ...poses.get(p.id) })), mates: project.mates };
  const kin = kinematics(rest);

  // A joint is as deep as the number of joints that carry the part it turns on; it hangs on the deepest of them.
  const carriers = kin.joints.map((m, n) => kin.carriers(m.a.partId).filter((c) => c !== n));
  const parents = carriers.map((list) => (list.length ? list.reduce((best, c) => (carriers[c].length >= carriers[best].length ? c : best)) : -1));

  const points = kin.joints.map((mate): { point: Vec3; axis: Vec3 } => {
    const a = kin.parts.get(mate.a.partId);
    const port = a && lookup(a.moduleId)?.ports?.find((p) => p.id === mate.a.portId);
    if (!a || !port) {
      notes.push(`Joint ${mate.joint.name} has no place: the mounting point it turns on is gone.`);
      return { point: [0, 0, 0], axis: [0, 0, 1] };
    }
    const at = portWorld(a, port);
    return { point: at.position, axis: at.axis };
  });

  const joints: ChainJoint[] = kin.joints.map((mate, n) => ({
    id: mate.id,
    name: mate.joint.name,
    type: mate.joint.type,
    ...(mate.joint.type === 'continuous' ? {} : { min: mate.joint.min, max: mate.joint.max }),
    rest: restValue(mate.joint),
    parent: parents[n],
    point: roundVec(points[n].point),
    origin: roundVec(parents[n] < 0 ? points[n].point : sub(points[n].point, points[parents[n]].point)),
    axis: roundVec(points[n].axis, 6),
    ...(mate.joint.actuator ? { actuator: mate.joint.actuator } : {}),
  }));

  // A limb ends at a joint nothing else hangs on.
  const leaves = joints.map((_, n) => n).filter((n) => !parents.includes(n));
  const limbs: ChainLimb[] = [];
  for (const leaf of leaves) {
    const chain: number[] = [];
    for (let n = leaf; n >= 0 && !chain.includes(n); n = parents[n]) chain.unshift(n);
    const tip = limbTip(kin, lookup, leaf);
    const part = tip && kin.parts.get(tip.part);
    const end: Vec3 = tip && part ? roundVec(v3(tip.local).applyMatrix4(poseMatrix(part.position, part.rotation)).toArray() as Vec3) : points[leaf].point;
    const links = chain.slice(1).map((n, i) => betweenAxes(points[chain[i]].point, points[chain[i]].axis, points[n].point, points[n].axis));
    const lengths = [...links, fromAxis(end, points[leaf].point, points[leaf].axis)].map((d) => round(d, 2));
    limbs.push({ name: commonPrefix(chain.map((n) => joints[n].name)), joints: chain, tip: roundVec(sub(end, points[leaf].point)), lengths });
  }
  // A limb whose joints share no name is called after the sub-assembly its end is in, else by its number.
  limbs.forEach((limb, i) => {
    if (limb.name) return;
    const last = kin.parts.get(kin.joints[limb.joints[limb.joints.length - 1]].b.partId);
    let assembly = project.assemblies.find((a) => a.id === last?.assemblyId);
    for (const seen = new Set<string>(); assembly?.parentId && !seen.has(assembly.id); assembly = project.assemblies.find((a) => a.id === assembly!.parentId) ?? assembly) seen.add(assembly.id);
    limb.name = assembly?.name ?? `Limb ${i + 1}`;
  });
  return { joints, limbs, notes };
}
