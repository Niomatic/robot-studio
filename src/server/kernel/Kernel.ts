import { encodeMesh } from '@core/meshCodec';
import type { DistanceResult } from '@core/clearance';
import type { DrawingGeometry, ViewRequest } from '@core/drawing/types';
import type { EdgeInfo, FaceInfo, Feature, SolidDerived, Topology } from '@core/solid';
import type { Vec3 } from '@core/types';
import { cylindersOf, viewsOf } from './drawing';
import { evaluate } from './evaluate';
import { loadOcct, type Replicad } from './occt';
import { pairDistance } from './pairDistance';

export type ExportFormat = 'step' | 'stl';

export interface BuildResult {
  derived: Omit<SolidDerived, 'hash'>;
  /** Display mesh, encoded with core/meshCodec. */
  mesh: Uint8Array;
}

export interface SnapshotResult extends BuildResult {
  topology: Topology;
}

/** Where solid `b` sits in the frame of solid `a`: turned `angle` degrees about `axis` through the origin, then moved `by`. */
export interface PairQuery {
  a: string;
  b: string;
  move: { axis: Vec3; angle: number; by: Vec3 };
}

/** The volume two solids share, in `a`'s frame; `error` when one of them could not be built. */
export interface PairResult {
  volume_mm3: number;
  center: Vec3;
  size: Vec3;
  error?: string;
  /** With `error`: the key of the shape that could not be built (absent when the intersection itself failed). */
  shape?: string;
}

/**
 * What Robot Studio asks of a CAD kernel. Everything outside this folder talks to this
 * interface, never to replicad or Open CASCADE directly — the kernel can be swapped.
 */
export interface KernelApi {
  /** Replays the features and returns the display mesh plus measured properties. */
  build(features: Feature[], assets: Record<string, Uint8Array>): Promise<BuildResult>;
  /** One shape evaluation; topology ranges address the exact face and edge buffers returned in mesh. */
  snapshot(features: Feature[], assets: Record<string, Uint8Array>): Promise<SnapshotResult>;
  /** Replays the features and writes the solid as a STEP or binary STL file. */
  exportAs(features: Feature[], assets: Record<string, Uint8Array>, format: ExportFormat): Promise<Uint8Array>;
  /** The faces and edges of the solid: what each is, where it is, and which part of the display mesh shows it. */
  topology(features: Feature[], assets: Record<string, Uint8Array>): Promise<Topology>;
  /**
   * The volume shared by pairs of solids (a boolean intersection). `shapes` maps the keys
   * used in `pairs` to feature lists; a key must always name the same features, because
   * built solids are kept between calls.
   */
  interference(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<PairResult[]>;
  /** Minimum solid distance and closest points in a's frame; failures never stand in for zero clearance. */
  distance(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<DistanceResult[]>;
  /** The lines of a drawing: each view with hidden lines told apart (a section with its cut faces), and the extent of every cylindrical face. */
  drawing(features: Feature[], assets: Record<string, Uint8Array>, views: ViewRequest[]): Promise<DrawingGeometry>;
}

type Body = import('replicad').Shape3D;

/** Rounded, and never −0 (which would not compare equal to 0 in saved projects and tests). */
const round = (n: number, digits = 3) => Math.round(n * 10 ** digits) / 10 ** digits || 0;
const roundVec = (v: readonly number[]): Vec3 => [round(v[0]), round(v[1]), round(v[2])];

const DIAGONAL = Math.SQRT1_2;

/**
 * The inertia tensor about the centre of mass. This build of Open CASCADE does not expose
 * the matrix itself, only the moment about an axis — so it is read along six axes:
 * for a unit direction n the moment is nᵀ·I·n, which gives the three products too.
 */
function inertiaAbout(r: Replicad, props: { MomentOfInertia(axis: unknown): number }, centre: Vec3): SolidDerived['inertia'] {
  const about = (direction: Vec3): number => {
    const axis = r.makeAx1(centre, direction);
    try {
      return props.MomentOfInertia(axis);
    } finally {
      axis.delete();
    }
  };
  const [xx, yy, zz] = [about([1, 0, 0]), about([0, 1, 0]), about([0, 0, 1])];
  const xy = about([DIAGONAL, DIAGONAL, 0]) - (xx + yy) / 2;
  const xz = about([DIAGONAL, 0, DIAGONAL]) - (xx + zz) / 2;
  const yz = about([0, DIAGONAL, DIAGONAL]) - (yy + zz) / 2;
  return [round(xx, 1), round(yy, 1), round(zz, 1), round(xy, 1), round(xz, 1), round(yz, 1)];
}

/** How finely a shape is meshed: fine enough to look smooth, coarse enough to stay light — 0.1 % of the part's size. */
function qualityOf(shape: Body): { tolerance: number; angularTolerance: number } {
  const [min, max] = shape.boundingBox.bounds;
  const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  return { tolerance: Math.min(0.5, Math.max(0.01, diagonal * 0.001)), angularTolerance: 0.25 };
}

function meshShape(shape: Body) {
  const quality = qualityOf(shape);
  return { faces: shape.mesh(quality), edges: shape.meshEdges(quality) };
}

function describe(r: Replicad, shape: Body, { faces, edges } = meshShape(shape)): BuildResult {
  const [min, max] = shape.boundingBox.bounds;
  let volume = 0;
  let centre: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  let inertia: SolidDerived['inertia'];
  try {
    const props = r.measureShapeVolumeProperties(shape);
    volume = props.volume;
    centre = props.centerOfMass;
    inertia = inertiaAbout(r, props.wrapped, centre);
  } catch {
    /* an imported surface model has no volume: keep 0 and the box centre */
  }
  return {
    derived: { bounds: { min: roundVec(min), max: roundVec(max) }, volume_mm3: round(volume, 2), centerOfMass: roundVec(centre), ...(inertia ? { inertia } : {}), triangles: faces.triangles.length / 3 },
    mesh: encodeMesh({
      positions: new Float32Array(faces.vertices),
      normals: new Float32Array(faces.normals),
      indices: new Uint32Array(faces.triangles),
      edges: new Float32Array(edges.lines),
    }),
  };
}

type Point = { toTuple(): [number, number, number] };
type KernelEdge = { geomType: string; length: number; startPoint: Point; endPoint: Point; pointAt(position: number): Point };
type KernelFace = { geomType: string; center: Point; normalAt(at?: unknown): Point; edges: KernelEdge[] };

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

function edgeInfo(edge: KernelEdge): EdgeInfo {
  const base = { length_mm: round(edge.length), start: roundVec(edge.startPoint.toTuple()), end: roundVec(edge.endPoint.toTuple()) };
  if (edge.geomType === 'LINE') return { kind: 'line', ...base };
  const circle = edge.geomType === 'CIRCLE' ? circleOf(edge) : null;
  return circle ? { kind: 'circle', ...base, center: roundVec(circle.center), radius: round(circle.radius) } : { kind: 'other', ...base };
}

function faceInfo(r: Replicad, face: KernelFace): FaceInfo {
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
      return { kind: 'cylinder', center: roundVec(center), axis: roundVec(axis), area_mm2, radius: round(first.radius), hole };
    }
  }
  return { kind: 'other', center: roundVec(middle), axis: roundVec(unit(face.normalAt().toTuple() as Vec3)), area_mm2 };
}

function topologyOf(r: Replicad, shape: Body, { faces: mesh, edges: lines } = meshShape(shape)): Topology {
  return {
    faces: (shape.faces as unknown as KernelFace[]).map((f) => faceInfo(r, f)),
    edges: (shape.edges as unknown as KernelEdge[]).map(edgeInfo),
    faceRanges: mesh.faceGroups.map((g) => [g.start, g.count]),
    // Edge groups count points; the mesh stores segments of two points.
    edgeRanges: lines.edgeGroups.map((g) => [g.start / 2, g.count / 2]),
    indices: mesh.triangles.length,
  };
}

/** Solids built for interference tests, by key. Lives as long as the kernel (the worker is recycled now and then). */
const bodies = new Map<string, Body | Error>();
const BODIES_KEPT = 600;

async function bodyFor(r: Replicad, key: string, shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>): Promise<Body> {
  let body = bodies.get(key);
  if (!body) {
    const features = shapes[key];
    if (!features?.length) throw new Error(`No shape was given for "${key}".`);
    if (bodies.size >= BODIES_KEPT) bodies.clear();
    body = await evaluate(r, features, assets).catch((e: Error) => e);
    bodies.set(key, body);
  }
  if (body instanceof Error) throw body;
  return body;
}

const NO_OVERLAP: PairResult = { volume_mm3: 0, center: [0, 0, 0], size: [0, 0, 0] };

function shared(r: Replicad, a: Body, b: Body, move: PairQuery['move']): PairResult {
  // Moving consumes the shape it is called on, so the kept solid is copied first.
  let placed = b.clone();
  if (Math.abs(move.angle) > 1e-9) placed = placed.rotate(move.angle, [0, 0, 0], move.axis);
  placed = placed.translate(move.by);
  let common: Body | null = null;
  try {
    common = a.intersect(placed);
    const props = r.measureShapeVolumeProperties(common);
    const volume = props.volume;
    if (!(volume > 1e-6)) return NO_OVERLAP;
    const [min, max] = common.boundingBox.bounds;
    return { volume_mm3: round(volume, 2), center: roundVec(props.centerOfMass), size: roundVec([max[0] - min[0], max[1] - min[1], max[2] - min[2]]) };
  } finally {
    placed.delete();
    common?.delete();
  }
}

/** The kernel running in the calling thread. The worker wraps exactly this. */
export const localKernel: KernelApi = {
  async distance(shapes, assets, pairs) {
    const r = await loadOcct();
    const out: DistanceResult[] = [];
    for (const q of pairs) {
      let building: string | undefined = q.a;
      try {
        const a = await bodyFor(r, q.a, shapes, assets);
        building = q.b;
        const b = await bodyFor(r, q.b, shapes, assets);
        building = undefined;
        out.push(pairDistance(r, a, b, q.move));
      } catch (e) {
        out.push({ status: 'failed', error: e instanceof Error ? e.message : 'The geometry kernel could not measure these two shapes.', ...(building ? { shape: building } : {}) });
      }
    }
    return out;
  },
  async interference(shapes, assets, pairs) {
    const r = await loadOcct();
    const out: PairResult[] = [];
    for (const q of pairs) {
      let building: string | undefined = q.a;
      try {
        const a = await bodyFor(r, q.a, shapes, assets);
        building = q.b;
        const b = await bodyFor(r, q.b, shapes, assets);
        building = undefined;
        out.push(shared(r, a, b, q.move));
      } catch (e) {
        out.push({ ...NO_OVERLAP, error: e instanceof Error ? e.message : 'the geometry kernel could not intersect these two shapes', ...(building ? { shape: building } : {}) });
      }
    }
    return out;
  },
  async build(features, assets) {
    const r = await loadOcct();
    return describe(r, await evaluate(r, features, assets));
  },
  async snapshot(features, assets) {
    const r = await loadOcct();
    const shape = await evaluate(r, features, assets);
    try {
      const mesh = meshShape(shape);
      return { ...describe(r, shape, mesh), topology: topologyOf(r, shape, mesh) };
    } finally {
      shape.delete();
    }
  },
  async topology(features, assets) {
    const r = await loadOcct();
    return topologyOf(r, await evaluate(r, features, assets));
  },
  async drawing(features, assets, views) {
    const r = await loadOcct();
    const shape = await evaluate(r, features, assets);
    try {
      return { views: viewsOf(r, shape, views), cylinders: cylindersOf(r, shape, (face) => faceInfo(r, face)) };
    } finally {
      shape.delete();
    }
  },
  async exportAs(features, assets, format) {
    const r = await loadOcct();
    const shape = await evaluate(r, features, assets);
    const blob = format === 'step' ? shape.blobSTEP() : shape.blobSTL({ binary: true });
    return new Uint8Array(await blob.arrayBuffer());
  },
};
