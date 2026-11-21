import { Triangle, Vector3 } from 'three';
import { roundVec, v3 } from '@core/math';
import type { Topology } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { SolidGeometry } from '@/three/solidMesh';
import { faceOfTriangle } from '@/three/topology';
import { snapDimension } from './dimensionSnap';

/** Snap within the clicked trimmed plane. A grid point across an edge or inside an opening would jump off the face. */
export function snapSurfacePoint(point: Vec3, triangle: number, topology: Topology | undefined, mesh: SolidGeometry | null, step: number): Vec3 {
  const geometry = mesh?.faces.geometry;
  const index = geometry?.index;
  if (step <= 0 || !topology || !geometry || !index || index.count !== topology.indices) return point;
  const face = faceOfTriangle(topology, triangle);
  if (topology.faces[face]?.kind !== 'plane') return point;
  const positions = geometry.getAttribute('position');
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  function readTriangle(i: number) {
    a.fromBufferAttribute(positions, index!.getX(i));
    b.fromBufferAttribute(positions, index!.getX(i + 1));
    c.fromBufferAttribute(positions, index!.getX(i + 2));
  }
  readTriangle(triangle * 3);
  const normal = Triangle.getNormal(a, b, c, new Vector3());
  const u = Math.abs(normal.x) > .95 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  u.addScaledVector(normal, -u.dot(normal)).normalize();
  const v = new Vector3().crossVectors(normal, u);
  const candidate = v3(point);
  const x = candidate.dot(u), y = candidate.dot(v);
  candidate.addScaledVector(u, snapDimension(x, step) - x).addScaledVector(v, snapDimension(y, step) - y);
  if (Triangle.containsPoint(candidate, a, b, c)) return roundVec(candidate.toArray(), 7);
  const [start, count] = topology.faceRanges[face];
  for (let i = start; i < start + count; i += 3) {
    readTriangle(i);
    if (Triangle.containsPoint(candidate, a, b, c)) return roundVec(candidate.toArray(), 7);
  }
  return point;
}
