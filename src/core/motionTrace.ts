import { Matrix4, Vector3 } from 'three';
import { geometryBounds } from './geometry';
import { kinematics, posedParts, type Kinematics, type Posed } from './joints';
import { portWorld } from './mate';
import { poseMatrix } from './math';
import { motionDuration, motionJoints, valuesAt } from './motion';
import type { ModuleLookup, Motion, Project, Vec3 } from './types';

/**
 * The trace of a motion (brief 199): the points it moves furthest — the tip of every limb it
 * moves, a foot, a finger — and the path each draws in space over the motion, which the
 * Motion place draws behind them as it plays. Pure: which points, and where they are.
 */

/** A point the trace follows: on a part, in the part's own frame (mm), at the end of the limb a joint moves. */
export interface TraceTip {
  part: string;
  local: Vec3;
  /** The last joint of the limb (mate id): the one nearest the tip that the motion moves. */
  joint: string;
}

/** At most this many tips: a robot of many limbs keeps its trace readable. */
const MOST_TIPS = 12;

/**
 * The tips a motion moves: for every joint it moves that carries no other joint it moves — the end of a limb — the point
 * of what that joint carries that is furthest from its axis, on the end of that part that points away from the joint.
 * Fasteners and wires are left out: a screw head is not where a limb ends.
 */
export function traceTips(project: Project, lookup: ModuleLookup, motion: Motion, kin: Kinematics = kinematics(project)): TraceTip[] {
  const moved = new Set(motionJoints(motion));
  const indices = kin.joints.flatMap((mate, n) => (moved.has(mate.id) ? [n] : []));
  const leaves = indices.filter((n) => {
    const carried = new Set(kin.carried(n));
    return !indices.some((m) => m !== n && carried.has(kin.joints[m].b.partId));
  });
  const tips: TraceTip[] = [];
  for (const n of leaves) {
    const tip = limbTip(kin, lookup, n);
    if (tip) tips.push({ ...tip, joint: kin.joints[n].id });
  }
  return tips.slice(0, MOST_TIPS);
}

/**
 * The end of the limb joint number `n` carries: the point of what it carries that is furthest from its axis, on the end
 * of that part that points away from the joint — in the part's own frame. Null when the joint has no place (a port that is gone).
 */
export function limbTip(kin: Kinematics, lookup: ModuleLookup, n: number): { part: string; local: Vec3 } | null {
  const mate = kin.joints[n];
  const a = kin.parts.get(mate.a.partId);
  const port = a && lookup(a.moduleId)?.ports?.find((p) => p.id === mate.a.portId);
  if (!a || !port) return null;
  const anchor = new Vector3(...portWorld(a, port).position);
  let best: { part: string; local: Vec3; far: number } | null = null;
  for (const id of kin.carried(n)) {
    const part = kin.parts.get(id);
    const def = part && lookup(part.moduleId);
    if (!part || !def || part.route || def.category === 'fastener' || def.category === 'wire') continue;
    const box = geometryBounds(def.geometry);
    const place = poseMatrix(part.position, part.rotation);
    const corner = new Vector3();
    let far = 0;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? box.max[0] : box.min[0], k & 2 ? box.max[1] : box.min[1], k & 4 ? box.max[2] : box.min[2]).applyMatrix4(place);
      far = Math.max(far, corner.distanceTo(anchor));
    }
    if (best && far <= best.far) continue;
    // The end of the part that points away from the joint: the middle of its box, moved out to the face along the axis that points that way most.
    const middle: Vec3 = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2) as Vec3;
    const away = new Vector3(...middle).applyMatrix4(place).sub(anchor).applyMatrix4(new Matrix4().extractRotation(place).invert());
    const axis = [0, 1, 2].reduce((m, i) => (Math.abs(away.getComponent(i)) > Math.abs(away.getComponent(m)) ? i : m), 0);
    const local = [...middle] as Vec3;
    local[axis] = away.getComponent(axis) >= 0 ? box.max[axis] : box.min[axis];
    best = { part: id, local, far };
  }
  return best ? { part: best.part, local: best.local } : null;
}

/** Where every tip is over one run of the motion: `samples + 1` moments from its start to its end, each a point per tip (mm, the robot's frame). */
export function tracePaths(project: Project, lookup: ModuleLookup, motion: Motion, tips: TraceTip[], samples = 120, kin: Kinematics = kinematics(project)): Vec3[][] {
  const duration = motionDuration(motion);
  const paths: Vec3[][] = tips.map(() => []);
  if (!tips.length || duration <= 0) return paths;
  let before: Posed | undefined;
  const at = new Vector3();
  for (let i = 0; i <= samples; i++) {
    const values = valuesAt(motion, (duration * i) / samples);
    const poses = posedParts(project, lookup, values, kin, before);
    before = { values, poses };
    tips.forEach((tip, k) => {
      const pose = poses.get(tip.part) ?? kin.parts.get(tip.part);
      if (!pose) return;
      at.set(...tip.local).applyMatrix4(poseMatrix(pose.position, pose.rotation));
      paths[k].push([at.x, at.y, at.z]);
    });
  }
  return paths;
}

/**
 * Where a path is `t` seconds into a motion of `duration`, between its samples; a repeating motion goes round, one that
 * plays once stays at its ends.
 */
export function pathAt(path: readonly Vec3[], duration: number, t: number, loop: boolean): Vec3 {
  const last = path.length - 1;
  if (last < 1 || duration <= 0) return path[0] ?? [0, 0, 0];
  const s = loop ? ((t % duration) + duration) % duration : Math.min(Math.max(t, 0), duration);
  const f = (s / duration) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const k = f - i;
  const [p, q] = [path[i], path[i + 1]];
  return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
}

/** How far back the trace reaches, seconds of the motion: most of a cycle for one that repeats, all it has played for one that plays once. */
export const traceWindow = (duration: number, loop: boolean, t: number): number => (loop ? duration * 0.92 : Math.min(Math.max(t, 0), duration));
