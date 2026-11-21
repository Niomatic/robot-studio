import { round, roundVec } from '@core/math';
import type { EdgeInfo, FaceInfo } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { Replicad } from './occt';

type Point = { toTuple(): [number, number, number] };
export type KernelEdge = { geomType: string; length: number; startPoint: Point; endPoint: Point; pointAt(position: number): Point };
export type KernelFace = { geomType: string; center: Point; normalAt(at?: unknown): Point; edges: KernelEdge[] };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

/**
 * The circle through three points of an arc: centre, radius and the normal of its plane.
 * This build of Open CASCADE does not expose the curve's own circle, so it is measured.
 */
function circleOf(edge: KernelEdge): { center: Vec3; radius: number; normal: Vec3 } | null {
  const [a, b, c] = [0, 1 / 3, 2 / 3].map((t) => edge.pointAt(t).toTuple() as Vec3);
  const [ab, ac] = [sub(b, a), sub(c, a)];
  const n = cross(ab, ac);
  const nn = dot(n, n);
  if (nn < 1e-12) return null;
  // circumcentre = a + (n × (|ac|² ab − |ab|² ac)) / (2 |n|²)
  const t = cross(n, sub(ab.map((v) => v * dot(ac, ac)) as Vec3, ac.map((v) => v * dot(ab, ab)) as Vec3));
  const center: Vec3 = [a[0] + t[0] / (2 * nn), a[1] + t[1] / (2 * nn), a[2] + t[2] / (2 * nn)];
  return { center, radius: Math.hypot(...sub(a, center)), normal: unit(n) };
}

export function edgeInfo(edge: KernelEdge): EdgeInfo {
  const length = edge.length;
  const base = { length_mm: round(length), start: roundVec(edge.startPoint.toTuple()), end: roundVec(edge.endPoint.toTuple()),
    ...(length > 1e-7 ? { pickPoint: edge.pointAt(0.5).toTuple() } : {}) };
  if (edge.geomType === 'LINE') return { kind: 'line', ...base };
  const circle = edge.geomType === 'CIRCLE' ? circleOf(edge) : null;
  return circle ? { kind: 'circle', ...base, center: roundVec(circle.center), radius: round(circle.radius) } : { kind: 'other', ...base };
}

export function faceInfo(r: Replicad, face: KernelFace): FaceInfo {
  const area_mm2 = round(r.measureArea(face as never), 2);
  const middle = face.center.toTuple() as Vec3;
  if (face.geomType === 'PLANE') return { kind: 'plane', center: roundVec(middle), axis: roundVec(unit(face.normalAt().toTuple() as Vec3)), area_mm2 };
  if (face.geomType === 'CYLINDRE') {
    // A cylinder is known by its circular rims: their radius, and the line through their centres.
    const rims = face.edges.filter((e) => e.geomType === 'CIRCLE').map((e) => ({ edge: e, circle: circleOf(e) })).filter((x) => x.circle);
    if (rims.length) {
      const first = rims[0].circle!;
      const far = rims.map((x) => x.circle!).find((c) => Math.hypot(...sub(c.center, first.center)) > 1e-6);
      const axis = far ? unit(sub(far.center, first.center)) : first.normal;
      const center: Vec3 = far ? [(first.center[0] + far.center[0]) / 2, (first.center[1] + far.center[1]) / 2, (first.center[2] + far.center[2]) / 2] : first.center;
      // The solid's outward normal on the wall of a hole points at the axis; on a shaft it points away.
      const onWall = rims[0].edge.startPoint;
      const outward = face.normalAt(onWall as never).toTuple() as Vec3;
      const hole = dot(outward, sub(first.center, onWall.toTuple() as Vec3)) > 0;
      const full = rims.filter(({ circle, edge }) => Math.abs(edge.length - 2 * Math.PI * circle!.radius) < 1e-4 && Math.abs(circle!.radius - first.radius) < 1e-4);
      const start = full[0]?.circle?.center;
      const end = start && full.find(({circle}) => Math.hypot(...sub(circle!.center, start)) > 1e-4)?.circle?.center;
      return { kind: 'cylinder', center: roundVec(center), axis: roundVec(axis, 8), area_mm2, radius: round(first.radius),
        hole, ...(start && end ? { rims: [roundVec(start, 6), roundVec(end, 6)] as [Vec3, Vec3] } : {}) };
    }
  }
  return { kind: 'other', center: roundVec(middle), axis: roundVec(unit(face.normalAt().toTuple() as Vec3)), area_mm2 };
}
