import { v3 } from '@core/math';
import type { Topology } from '@core/solid';
import type { Vec3 } from '@core/types';

/** A size ruler runs on an adjacent face, perpendicular to the selected edge. */
export function finishDimension(topology: Topology, index: number) {
  const edge = topology.edges[index];
  if (!edge?.pickPoint) return null;
  const origin = edge.pickPoint;
  if (edge.center) {
    const inward = v3(edge.center).sub(v3(origin));
    if (inward.lengthSq() > 1e-12) return { origin, axis: inward.normalize().toArray() };
  }
  const face = topology.faces.find((face, i) => face.kind === 'plane' && topology.faceEdges?.[i]?.includes(index));
  if (!face) return null;
  const axis = v3(edge.end).sub(v3(edge.start)).cross(v3(face.axis));
  if (axis.lengthSq() < 1e-12) return null;
  if (axis.dot(v3(face.center).sub(v3(origin))) < 0) axis.negate();
  return { origin, axis: axis.normalize().toArray() as Vec3 };
}
