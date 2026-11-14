import type { Vec3 } from './types';

/**
 * Questions about a point and a solid, answered on the solid's triangle mesh: is the point
 * inside, how far is the surface, and where is its nearest point. This is what a wire
 * needs to know about the parts it runs past (core/wireClash.ts); the exact interference
 * of two solids stays the kernel's job.
 */

export interface MeshField {
  positions: Float32Array;
  indices: Uint32Array;
  /** Bounds of every triangle, six numbers each: a quick way to skip the ones that are far. */
  boxes: Float32Array;
  min: Vec3;
  max: Vec3;
}

export interface Probe {
  /** Distance from the point to the surface; negative when the point is inside the solid. */
  distance: number;
  /** The nearest point of the surface. */
  nearest: Vec3;
}

export function meshField(mesh: { positions: Float32Array; indices: Uint32Array }): MeshField {
  const { positions, indices } = mesh;
  const count = Math.floor(indices.length / 3);
  const boxes = new Float32Array(count * 6);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < count; t++) {
    for (let axis = 0; axis < 3; axis++) {
      const a = positions[indices[t * 3] * 3 + axis];
      const b = positions[indices[t * 3 + 1] * 3 + axis];
      const c = positions[indices[t * 3 + 2] * 3 + axis];
      const lo = Math.min(a, b, c);
      const hi = Math.max(a, b, c);
      boxes[t * 6 + axis] = lo;
      boxes[t * 6 + 3 + axis] = hi;
      if (lo < min[axis]) min[axis] = lo;
      if (hi > max[axis]) max[axis] = hi;
    }
  }
  return { positions, indices, boxes, min, max };
}

/** Squared distance from p to triangle abc, and the nearest point (Ericson, Real-Time Collision Detection 5.1.5). */
function nearestOnTriangle(px: number, py: number, pz: number, P: Float32Array, a: number, b: number, c: number, out: Vec3): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2];
  const abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az;
  const acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  let v = 0;
  let w = 0;
  if (d1 <= 0 && d2 <= 0) {
    // vertex a
  } else {
    const bpx = px - P[b], bpy = py - P[b + 1], bpz = pz - P[b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
      else {
        const cpx = px - P[c], cpy = py - P[c + 1], cpz = pz - P[c + 2];
        const d5 = abx * cpx + aby * cpy + abz * cpz;
        const d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) w = 1;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
              w = (d4 - d3) / (d4 - d3 + (d5 - d6));
              v = 1 - w;
            } else {
              const denom = 1 / (va + vb + vc);
              v = vb * denom;
              w = vc * denom;
            }
          }
        }
      }
    }
  }
  out[0] = ax + abx * v + acx * w;
  out[1] = ay + aby * v + acy * w;
  out[2] = az + abz * v + acz * w;
  const dx = px - out[0], dy = py - out[1], dz = pz - out[2];
  return dx * dx + dy * dy + dz * dz;
}

// A ray that is parallel to no face of an ordinary part and passes through no edge by accident.
const RAY: Vec3 = [0.9989, 0.0331, 0.0327];

/** Inside a closed mesh: a ray from the point crosses its surface an odd number of times (Möller–Trumbore). */
export function isInside(field: MeshField, p: Vec3): boolean {
  for (let axis = 0; axis < 3; axis++) if (p[axis] < field.min[axis] || p[axis] > field.max[axis]) return false;
  const { positions: P, indices, boxes } = field;
  let crossings = 0;
  // The ray runs towards +x and climbs only slightly in y and z on its way out of the part:
  // a triangle behind the point, below it, or above where the ray can get to is never crossed.
  const climb = (field.max[0] - p[0]) * 0.034 + 1e-6;
  for (let t = 0; t * 3 < indices.length; t++) {
    const o = t * 6;
    if (boxes[o + 3] < p[0] || boxes[o + 4] < p[1] - 1e-6 || boxes[o + 1] > p[1] + climb || boxes[o + 5] < p[2] - 1e-6 || boxes[o + 2] > p[2] + climb) continue;
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const hx = RAY[1] * e2z - RAY[2] * e2y, hy = RAY[2] * e2x - RAY[0] * e2z, hz = RAY[0] * e2y - RAY[1] * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (RAY[0] * qx + RAY[1] * qy + RAY[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 1e-9) crossings++;
  }
  return crossings % 2 === 1;
}

/**
 * Where a point stands against the solid. Outside and farther than `reach` from its
 * surface the answer is null (nothing to say); inside, the nearest surface is always found.
 */
export function probe(field: MeshField, p: Vec3, reach: number): Probe | null {
  for (let axis = 0; axis < 3; axis++) if (p[axis] < field.min[axis] - reach || p[axis] > field.max[axis] + reach) return null;
  const inside = isInside(field, p);
  const { positions, indices, boxes } = field;
  let best = inside ? Infinity : reach * reach;
  const nearest: Vec3 = [0, 0, 0];
  const candidate: Vec3 = [0, 0, 0];
  let found = false;
  for (let t = 0; t * 3 < indices.length; t++) {
    // A triangle whose box is farther than the best so far cannot be nearer.
    let gap = 0;
    for (let axis = 0; axis < 3; axis++) {
      const d = Math.max(boxes[t * 6 + axis] - p[axis], p[axis] - boxes[t * 6 + 3 + axis], 0);
      gap += d * d;
    }
    if (gap > best) continue;
    const d2 = nearestOnTriangle(p[0], p[1], p[2], positions, indices[t * 3] * 3, indices[t * 3 + 1] * 3, indices[t * 3 + 2] * 3, candidate);
    if (d2 <= best) {
      best = d2;
      nearest[0] = candidate[0];
      nearest[1] = candidate[1];
      nearest[2] = candidate[2];
      found = true;
    }
  }
  if (!found) return null;
  return { distance: inside ? -Math.sqrt(best) : Math.sqrt(best), nearest };
}
