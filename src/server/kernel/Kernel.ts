import { encodeMesh } from '@core/meshCodec';
import type { Feature, SolidDerived } from '@core/solid';
import type { Vec3 } from '@core/types';
import { evaluate } from './evaluate';
import { loadOcct, type Replicad } from './occt';

export type ExportFormat = 'step' | 'stl';

export interface BuildResult {
  derived: Omit<SolidDerived, 'hash'>;
  /** Display mesh, encoded with core/meshCodec. */
  mesh: Uint8Array;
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
  /** Replays the features and writes the solid as a STEP or binary STL file. */
  exportAs(features: Feature[], assets: Record<string, Uint8Array>, format: ExportFormat): Promise<Uint8Array>;
  /**
   * The volume shared by pairs of solids (a boolean intersection). `shapes` maps the keys
   * used in `pairs` to feature lists; a key must always name the same features, because
   * built solids are kept between calls.
   */
  interference(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<PairResult[]>;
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

function describe(r: Replicad, shape: Body): BuildResult {
  const [min, max] = shape.boundingBox.bounds;
  const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  // Fine enough to look smooth, coarse enough to stay light: 0.1 % of the part's size.
  const quality = { tolerance: Math.min(0.5, Math.max(0.01, diagonal * 0.001)), angularTolerance: 0.25 };
  const faces = shape.mesh(quality);
  const edges = shape.meshEdges(quality);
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
  async exportAs(features, assets, format) {
    const r = await loadOcct();
    const shape = await evaluate(r, features, assets);
    const blob = format === 'step' ? shape.blobSTEP() : shape.blobSTL({ binary: true });
    return new Uint8Array(await blob.arrayBuffer());
  },
};
