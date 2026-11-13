import { boundsOverlap } from './geometry';
import { poseMatrix, quatFromEulerDeg, RAD2DEG, round, roundVec, toVec3, v3 } from './math';
import type { Bounds, Issue, PartInstance, Vec3 } from './types';

/**
 * The pure half of interference checking: which pairs are worth asking the kernel about,
 * how one part sits relative to another, and how a hit is worded. The kernel (server)
 * does the boolean intersection itself.
 */

export type Pose = Pick<PartInstance, 'position' | 'rotation'>;

/** How solid `b` sits in the frame of solid `a`: turned about an axis through a's origin, then shifted. */
export interface RelativeMove {
  axis: Vec3;
  /** Degrees. */
  angle: number;
  by: Vec3;
}

/** Two parts in the same relative pose always give the same value, wherever the pair is in the world. */
export function relativeMove(a: Pose, b: Pose): RelativeMove {
  const inverse = quatFromEulerDeg(a.rotation).invert();
  const q = inverse.clone().multiply(quatFromEulerDeg(b.rotation)).normalize();
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const sin = Math.hypot(q.x, q.y, q.z);
  const angle = round(2 * Math.atan2(sin, q.w) * RAD2DEG, 3);
  const axis: Vec3 = angle === 0 ? [0, 0, 1] : roundVec([q.x / sin, q.y / sin, q.z / sin], 5);
  return { axis, angle, by: toVec3(v3(b.position).sub(v3(a.position)).applyQuaternion(inverse)) };
}

/** A point given in a part's own frame, in world coordinates. */
export const toWorld = (pose: Pose, point: Vec3): Vec3 => toVec3(v3(point).applyMatrix4(poseMatrix(pose.position, pose.rotation)));

/** Index pairs whose boxes overlap by more than `slack` mm on every axis — the only ones that can share volume. */
export function overlappingPairs(boxes: Bounds[], slack = 0.01): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const o = boundsOverlap(boxes[i], boxes[j]);
      if (o && Math.min(...o) > slack) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** Two parts occupying the same space. `at` and `size` locate the shared volume in the world. */
export interface Interference {
  a: string;
  b: string;
  volume_mm3: number;
  at: Vec3;
  size: Vec3;
}

/** Below this a shared volume is a touching fit or rounding, not a collision. */
export const MIN_INTERFERENCE_MM3 = 0.5;
/** From here on it cannot be assembled; below it is worth a look (a tight fit, a rough catalog shape). */
const CLASH_MM3 = 5;

const mm = (n: number) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1));

export function interferenceIssue(hit: Interference, nameOf: (partId: string) => string): Issue {
  const where = `around [${hit.at.map(mm).join(', ')}], a region of about ${hit.size.map(mm).join(' × ')} mm`;
  return {
    severity: hit.volume_mm3 >= CLASH_MM3 ? 'error' : 'warning',
    code: 'assembly.interference',
    message: `${hit.a} (${nameOf(hit.a)}) and ${hit.b} (${nameOf(hit.b)}) occupy the same space: ${mm(hit.volume_mm3)} mm³ ${where}.`,
    parts: [hit.a, hit.b],
    at: hit.at,
    volume_mm3: hit.volume_mm3,
  };
}
