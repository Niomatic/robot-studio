import type { Curve2, CylinderFace, ViewLines, ViewRequest } from '@core/drawing/types';
import type { FaceInfo } from '@core/solid';
import type { Vec2, Vec3 } from '@core/types';
import type { Replicad } from './occt';

/**
 * The geometry of a drawing: views of a solid as 2D lines with the hidden ones told apart
 * (Open CASCADE's hidden-line removal, through replicad's makeProjectedEdges), a section
 * with the outline of what the cut went through, and how far every cylindrical face runs.
 */

type Body = import('replicad').Shape3D;
type Point = { toTuple(): [number, number, number] };
type Edge = { geomType: string; startPoint: Point; endPoint: Point; pointAt(position: number): Point; delete(): void };
type Wire = { edges: Edge[] };
type Face = { geomType: string; center: Point; normalAt(): Point; edges: Edge[]; clone(): { outerWire(): Wire; innerWires(): Wire[] } };

const SAMPLES = 32;
const round = (n: number): number => Math.round(n * 1e4) / 1e4 || 0;
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const apart = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const degrees = (c: Vec2, p: Vec2): number => (((Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI) + 360) % 360;

/** The circle through three points, or null when they lie on a line. */
function circleThrough(a: Vec2, b: Vec2, c: Vec2): { c: Vec2; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const [aa, bb, cc] = [a, b, c].map((p) => p[0] * p[0] + p[1] * p[1]);
  const centre: Vec2 = [(aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d, (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d];
  return { c: centre, r: apart(centre, a) };
}

/**
 * An edge as the simplest curve that is exactly it: a line, an arc of a circle, or — for
 * an ellipse or a spline — the points along it. The kernel names most projected arcs
 * "spline", so every edge that is not a line is measured rather than believed.
 */
function curveOf(edge: Edge, flat: (p: Vec3) => Vec2): Curve2 | null {
  const points = edge.geomType === 'LINE' ? [flat(edge.startPoint.toTuple()), flat(edge.endPoint.toTuple())] : Array.from({ length: SAMPLES + 1 }, (_, i) => flat(edge.pointAt(i / SAMPLES).toTuple()));
  const [first, last] = [points[0], points[points.length - 1]];
  // The two points farthest apart: the ends of the line, when the edge is one.
  const far = (from: Vec2) => points.reduce((best, p) => (apart(from, p) > apart(from, best) ? p : best), from);
  const a = far(first);
  const b = far(a);
  const span = apart(a, b);
  if (span < 1e-6) return null;
  const off = (p: Vec2) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / span;
  if (points.every((p) => off(p) < 1e-6)) return { kind: 'line', a: [round(a[0]), round(a[1])], b: [round(b[0]), round(b[1])] };
  const third = Math.floor(SAMPLES / 3);
  const circle = circleThrough(points[0], points[third], points[2 * third]);
  if (circle && points.every((p) => Math.abs(apart(circle.c, p) - circle.r) < 1e-5 * circle.r + 1e-6)) {
    const c: Vec2 = [round(circle.c[0]), round(circle.c[1])];
    if (apart(first, last) < 1e-6) return { kind: 'arc', c, r: round(circle.r), from: 0, to: 360 };
    // Which way round the edge runs: the sign of the area its points sweep about the centre.
    const swept = points.slice(1).reduce((sum, p, i) => sum + (points[i][0] - c[0]) * (p[1] - c[1]) - (points[i][1] - c[1]) * (p[0] - c[0]), 0);
    const [from, to] = swept > 0 ? [degrees(c, first), degrees(c, last)] : [degrees(c, last), degrees(c, first)];
    return { kind: 'arc', c, r: round(circle.r), from: round(from), to: round(to > from ? to : to + 360) };
  }
  return { kind: 'poly', points: points.map((p): Vec2 => [round(p[0]), round(p[1])]) };
}

const curvesOf = (edges: Edge[], flat: (p: Vec3) => Vec2): Curve2[] => edges.map((e) => curveOf(e, flat)).filter((c): c is Curve2 => c !== null);

/** The part with everything nearer the viewer than `cutAt` taken away. */
function cutAway(r: Replicad, shape: Body, out: Vec3, cutAt: number): Body {
  const k = out.findIndex((n) => Math.abs(n) > 0.999);
  if (k < 0) throw new Error('A section is cut square to an axis of the part.');
  const [min, max] = shape.boundingBox.bounds;
  const lo = min.map((n) => n - 1) as Vec3;
  const hi = max.map((n) => n + 1) as Vec3;
  const plane = out[k] > 0 ? cutAt : -cutAt;
  if (!(plane > min[k] + 1e-6 && plane < max[k] - 1e-6)) throw new Error('The cutting plane does not pass through the part.');
  if (out[k] > 0) lo[k] = plane;
  else hi[k] = plane;
  return shape.clone().cut(r.makeBox(lo, hi) as never) as Body;
}

function viewOf(r: Replicad, shape: Body, view: ViewRequest): ViewLines {
  const up = cross(view.out, view.right);
  let body = shape;
  try {
    if (view.cutAt !== undefined) body = cutAway(r, shape, view.out, view.cutAt);
    // The camera stands at the origin, so a point of the part lands on paper at (p · right, p · up).
    const camera = new r.ProjectionCamera([0, 0, 0], view.out, view.right);
    const { visible, hidden } = r.makeProjectedEdges(body as never, camera, view.hidden) as unknown as { visible: Edge[]; hidden: Edge[] };
    const onPaper = (p: Vec3): Vec2 => [p[0], p[1]];
    const lines: ViewLines = { id: view.id, visible: curvesOf(visible, onPaper), hidden: curvesOf(hidden, onPaper) };
    for (const e of [...visible, ...hidden]) e.delete();
    camera.delete();
    if (view.cutAt !== undefined) {
      const fromModel = (p: Vec3): Vec2 => [dot(p, view.right), dot(p, up)];
      const made = (body.faces as unknown as Face[]).filter((f) => f.geomType === 'PLANE' && Math.abs(dot(f.normalAt().toTuple(), view.out)) > 0.999 && Math.abs(dot(f.center.toTuple(), view.out) - view.cutAt!) < 1e-4);
      // replicad's outerWire and innerWires use up the face they are called on, hence the copies.
      lines.cut = made.flatMap((f) => [f.clone().outerWire(), ...f.clone().innerWires()]).map((w) => curvesOf(w.edges, fromModel));
    }
    return lines;
  } catch (e) {
    return { id: view.id, visible: [], hidden: [], error: e instanceof Error ? e.message : 'the geometry kernel could not project this view' };
  } finally {
    if (body !== shape) body.delete();
  }
}

export const viewsOf = (r: Replicad, shape: Body, views: ViewRequest[]): ViewLines[] => views.map((v) => viewOf(r, shape, v));

/** How far past the end of a hole the kernel looks for material, and the size of the probe it looks with. */
const BEYOND = 0.05;
const PROBE = 0.01;

/** Whether the point is inside the material: a tiny box there shares volume with the solid. */
function isMaterial(r: Replicad, shape: Body, at: Vec3): boolean {
  const probe = r.makeBox([at[0] - PROBE, at[1] - PROBE, at[2] - PROBE], [at[0] + PROBE, at[1] + PROBE, at[2] + PROBE]);
  let common: Body | null = null;
  try {
    common = shape.intersect(probe as never) as Body;
    return r.measureShapeVolumeProperties(common).volume > 1e-9;
  } catch {
    return false;
  } finally {
    common?.delete();
    probe.delete();
  }
}

/**
 * Every cylindrical face with its extent along its axis — and, for a hole, whether each
 * end is closed (a blind hole) or opens into space. `infoOf` is the kernel's own reading
 * of a face (centre, axis, radius, hole or shaft).
 */
export function cylindersOf(r: Replicad, shape: Body, infoOf: (face: never) => FaceInfo): CylinderFace[] {
  const out: CylinderFace[] = [];
  for (const face of shape.faces as unknown as Face[]) {
    if (face.geomType !== 'CYLINDRE') continue;
    const info = infoOf(face as never);
    if (info.kind !== 'cylinder' || !info.radius) continue;
    const along = face.edges.flatMap((e) => [e.startPoint, e.endPoint, e.pointAt(0.5)]).map((p) => dot(p.toTuple(), info.axis) - dot(info.center, info.axis));
    const [from, to] = [Math.min(...along), Math.max(...along)];
    if (!(to - from > 1e-6)) continue;
    const sweep = Math.min(1, info.area_mm2 / (2 * Math.PI * info.radius * (to - from)));
    const at = (t: number): Vec3 => [info.center[0] + info.axis[0] * t, info.center[1] + info.axis[1] * t, info.center[2] + info.axis[2] * t];
    out.push({
      center: info.center,
      axis: info.axis,
      radius: info.radius,
      hole: !!info.hole,
      from: round(from),
      to: round(to),
      sweep: round(sweep),
      // A fillet is a hollow quarter of a cylinder: only what goes at least half-way round is probed as a hole.
      ...(info.hole && sweep > 0.49 ? { closed: [isMaterial(r, shape, at(from - BEYOND)), isMaterial(r, shape, at(to + BEYOND))] as [boolean, boolean] } : {}),
    });
  }
  return out;
}
