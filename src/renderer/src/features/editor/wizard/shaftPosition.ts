import type { Topology } from '@core/solid';
import { round, toVec3, v3 } from '@core/math';
import type { Vec3 } from '@core/types';
import { faceOfTriangle } from '@/three/topology';

/** Select an exposed cylinder or its circular end. The nearer rim is the die entry. */
export function shaftPosition(topology: Topology, triangle: number, point: Vec3) {
  const hit = topology.faces[faceOfTriangle(topology, triangle)];
  if (!hit || hit.kind === 'other') return null;
  const shafts = hit.kind === 'cylinder' ? [hit] : topology.faces;
  let best: { at: Vec3; axis: Vec3; diameter: number; available: number; score: number } | null = null;
  for (const face of shafts) {
    if (face.kind !== 'cylinder' || face.hole || !face.rims || !face.radius) continue;
    for (const side of [0, 1]) {
      const at = face.rims[side], toEnd = v3(face.rims[1 - side]).sub(v3(at));
      const available = toEnd.length();
      if (!available) continue;
      const axis = toEnd.divideScalar(available);
      const delta = v3(point).sub(v3(at));
      const along = delta.dot(axis);
      const radial = delta.addScaledVector(axis, -along).length();
      if (hit.kind === 'plane' && (axis.dot(v3(hit.axis)) > -0.999 || Math.abs(along) > 0.02 || radial > face.radius + 0.02)) continue;
      const score = hit.kind === 'plane' ? Math.abs(radial - face.radius) : Math.abs(along);
      if (!best || score < best.score) best = { at, axis: toVec3(axis, 8), diameter: round(face.radius * 2, 4), available: round(available, 4), score };
    }
  }
  return best;
}
