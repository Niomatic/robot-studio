import type { Vec3 } from '@core/types';
import type { Shape3D } from 'replicad';
import type { Replicad } from './occt';

/** Verify a picked/numeric start on the trimmed face and recover its exact surface point from the display mesh. */
export function faceEntry(r: Replicad, stock: Shape3D, picked: Vec3, axis: Vec3): Vec3 {
  const [lo, hi] = stock.boundingBox.bounds;
  const diagonal = Math.hypot(...lo.map((v, i) => hi[i] - v));
  const meshTolerance = Math.max(.01, Math.min(.5, diagonal * .001));
  const vertex = r.makeVertex(picked);
  const distance = new r.DistanceTool();
  const faces = stock.faces;
  let best: Vec3 | undefined;
  let nearest = Infinity;
  try {
    for (const face of faces) {
      const d = distance.distanceBetween(vertex, face);
      if (d >= nearest || d > (face.geomType === 'PLANE' ? .001 : meshTolerance + .001)) continue;
      const p = distance.wrapped.PointOnShape2(1);
      const onFace: Vec3 = [p.X(), p.Y(), p.Z()];
      p.delete();
      const normal = face.normalAt(onFace);
      const outward = normal.toTuple();
      normal.delete();
      if (axis.reduce((sum, n, i) => sum + n * outward[i], 0) >= -1e-5) continue;
      best = onFace;
      nearest = d;
    }
    if (!best) throw new Error('Select an entry point on a face and point the drilling direction into the material.');
    return best;
  } finally {
    for (const face of faces) face.delete();
    distance.delete();
    vertex.delete();
  }
}
