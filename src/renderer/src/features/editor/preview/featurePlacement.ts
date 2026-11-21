import { roundVec, v3 } from '@core/math';
import type { Feature } from '@core/solid';
import type { Vec3 } from '@core/types';

export type PrimitiveTool = Extract<Feature, { op: 'box' | 'cylinder' | 'sphere' }>;
export type Placement = { point: Vec3; normal: Vec3 };
export const canPlace = (f: Feature): f is PrimitiveTool => f.op === 'box' || f.op === 'cylinder' || f.op === 'sphere';
export const hasToolVolume = (f: Feature) => canPlace(f) || f.op === 'extrude' || f.op === 'revolve' || f.op === 'body' || f.op === 'step';

/** The picked surface is the base of a cylinder, a contact plane of a box or the equator of a sphere. */
export function placeOnFace(f: PrimitiveTool, at: Vec3, normal: Vec3): PrimitiveTool {
  const axis = v3(normal).normalize().multiplyScalar(f.mode === 'cut' || f.mode === 'intersect' ? -1 : 1);
  if (f.op === 'cylinder') return { ...f, base: roundVec(at, 5), axis: roundVec(axis.toArray(), 8) };
  if (f.op === 'sphere') return { ...f, center: roundVec(at, 5) };
  const center = at.map((coordinate, i) => {
    const normal = axis.getComponent(i);
    return coordinate + (Math.abs(normal) < 1e-7 ? 0 : Math.sign(normal) * f.size[i] / 2);
  }) as Vec3;
  return { ...f, center: roundVec(center, 5) };
}

/** Keep the chosen point attached during sizing or a material-mode change. Explicit coordinate edits take over. */
export function adjustAtPlacement(current: Feature, next: Feature, anchor: Placement | undefined): Feature {
  if (!anchor || !canPlace(current) || !canPlace(next) || current.op !== next.op) return next;
  const expected = placeOnFace(current, anchor.point, anchor.normal);
  const location = (shape: PrimitiveTool) => shape.op === 'cylinder' ? [...(shape.base ?? [0, 0, 0]), ...(shape.axis ?? [0, 0, 1])] : shape.center ?? [0, 0, 0];
  const before = location(current), constrained = location(expected), after = location(next);
  if (before.some((n, i) => n !== constrained[i] || n !== after[i])) return next;
  return placeOnFace(next, anchor.point, anchor.normal);
}
