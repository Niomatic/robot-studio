import { toWorld, type Pose } from './interference';
import type { Bounds, Issue, Vec3 } from './types';

/** Closest solid points, in millimetres in the first shape's frame. Failure has no distance. */
export type DistanceResult =
  | { status: 'separated' | 'touching' | 'overlap'; distance_mm: number; pointA: Vec3; pointB: Vec3; volume_mm3?: number }
  | { status: 'failed'; error: string; shape?: string };

/** Candidate pairs include separated boxes whose nearest possible gap is within the requested clearance. */
export function clearancePairs(boxes: Bounds[], minimum_mm: number): [number, number][] {
  if (!Number.isFinite(minimum_mm) || minimum_mm < 0) throw new Error('Minimum clearance must be a finite number of millimetres, at least 0.');
  const pairs: [number, number][] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      let squared = 0;
      for (let axis = 0; axis < 3; axis++) {
        const gap = Math.max(0, boxes[i].min[axis] - boxes[j].max[axis], boxes[j].min[axis] - boxes[i].max[axis]);
        squared += gap * gap;
      }
      if (squared <= minimum_mm * minimum_mm) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** Present a query's shortfall without adding a persistent rule to the project. */
export function clearanceIssue(a: string, b: string, result: DistanceResult, minimum_mm: number, poseA: Pose, nameOf: (id: string) => string): Issue | null {
  const names = `${a} (${nameOf(a)}) and ${b} (${nameOf(b)})`;
  if (result.status === 'failed') return { severity: 'info', code: 'assembly.clearance_unchecked', message: `${names} could not be checked for clearance: ${result.error}`, parts: [a, b] };
  if (result.status !== 'overlap' && result.distance_mm >= minimum_mm) return null;
  const middle = result.pointA.map((v, i) => (v + result.pointB[i]) / 2) as Vec3;
  return {
    severity: result.status === 'overlap' ? 'error' : 'warning',
    code: 'assembly.clearance',
    message: result.status === 'overlap'
      ? `${names} overlap; the required clearance is ${minimum_mm} mm.`
      : `${names} have ${Number(result.distance_mm.toFixed(3))} mm clearance; at least ${minimum_mm} mm is required.`,
    parts: [a, b],
    at: toWorld(poseA, middle),
    ...(result.volume_mm3 !== undefined ? { volume_mm3: result.volume_mm3 } : {}),
  };
}
