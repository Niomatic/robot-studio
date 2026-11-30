import { isFiniteVec3 } from './math';
import { parseThread } from './drawing/thread';
import { normalizeHolePreset, type HolePreset } from './holeStandards';
import { splineProblem } from './geometry2d/spline';
import type { Bounds, MaterialKind, Vec2, Vec3 } from './types';

/**
 * Solid geometry as data: an ordered list of features that the CAD kernel (Open CASCADE,
 * see src/server/kernel) replays into a real B-rep solid. The list is the source of
 * truth; meshes, bounds and mass are derived from it and cached.
 *
 * Units are mm and degrees. Features build one body, top to bottom.
 */

export type Axis = 'X' | 'Y' | 'Z';
export type PlaneName = 'XY' | 'XZ' | 'YZ';

/** How a new shape meets the body built so far. The first shape always starts the body. */
export type Mode = 'add' | 'cut' | 'intersect';

/** A closed 2D profile, drawn in a plane and centred on `at`. */
export type Sketch = (
  | { type: 'rect'; width: number; height: number; radius?: number }
  | { type: 'circle'; radius: number }
  | { type: 'polygon'; points: Vec2[] }
  | { type: 'spline'; points: Vec2[] }
) & { at?: Vec2 };

/** Which edges a fillet or chamfer applies to. Every given condition must hold; none = all edges. */
export interface EdgeSelector {
  /** Edges running along this axis. */
  direction?: Axis;
  /** Edges lying in this plane, at `at` along the plane's normal. */
  plane?: PlaneName;
  at?: number;
  /** Edges passing through this point. */
  near?: Vec3;
}

/** Optional entrance geometry or thread specification for a round hole. */
export type HoleProfile =
  | { type: 'counterbore'; diameter: number; depth: number }
  | { type: 'countersink'; diameter: number; angle: number }
  | { type: 'tapped'; thread: string; depth?: number; representation?: 'tap-drill' | 'modeled' };

export function holeSeatDepth(diameter: number, profile: Extract<HoleProfile, { type: 'counterbore' | 'countersink' }>): number {
  return profile.type === 'counterbore' ? profile.depth : (profile.diameter - diameter) / (2 * Math.tan(profile.angle * Math.PI / 360));
}

export type Feature =
  /** Box of `size`, centred on `center` (default: the origin). */
  | { op: 'box'; size: Vec3; center?: Vec3; mode?: Mode }
  /** Cylinder starting at `base` (default: origin) and running `height` along `axis` (default +Z). */
  | { op: 'cylinder'; radius: number; height: number; base?: Vec3; axis?: Vec3; mode?: Mode }
  /** Ball of `radius` centred on `center` (default: the origin). */
  | { op: 'sphere'; radius: number; center?: Vec3; mode?: Mode }
  /** Sketch in `plane` (default XY), `offset` along its normal, pulled `height` along that normal. */
  | { op: 'extrude'; sketch: Sketch; height: number; plane?: PlaneName; offset?: number; mode?: Mode }
  /** Sketch drawn in the XZ plane (x = radius, y = height), turned `angle` degrees (default 360) about Z. */
  | { op: 'revolve'; sketch: Sketch; angle?: number; mode?: Mode }
  /** Round hole along `axis` (default −Z). Blind holes and recesses begin at the entry point `at`. */
  | { op: 'hole'; diameter: number; at: Vec3; axis?: Vec3; entry?: 'face'; depth?: number; profile?: HoleProfile; preset?: HolePreset; positions?: { at: Vec3; axis?: Vec3 }[] }
  /** Metric external thread on an existing shaft. The axis points into the shaft from its circular end. */
  | { op: 'externalThread'; thread: string; at: Vec3; axis: Vec3; length: number; representation?: 'cosmetic' | 'modeled' }
  | { op: 'fillet'; radius: number; edges?: EdgeSelector }
  | { op: 'chamfer'; distance: number; edges?: EdgeSelector }
  /** Hollow the body to a wall of `thickness`, leaving the face lying in `open` plane (at `at`) open. */
  | { op: 'shell'; thickness: number; open: PlaneName; at: number }
  | { op: 'translate'; by: Vec3 }
  | { op: 'rotate'; angle: number; axis?: Vec3; about?: Vec3 }
  /** Geometry imported from a STEP file — or an STL mesh, faceted — kept in the studio's asset store. */
  | { op: 'step'; asset: string; mode?: Mode }
  /** A sub-body: built on its own from its own features (so it can be turned or moved by itself), then combined. */
  | { op: 'body'; features: Feature[]; mode?: Mode };

export type HoleFeature = Extract<Feature, { op: 'hole' }>;

/** The first position is the original single hole; further positions inherit its direction. */
export function individualHoles(hole: HoleFeature): HoleFeature[] {
  if (!hole.positions?.length) return [hole];
  const { positions, ...first } = hole;
  return [first, ...positions.map((p) => ({ ...first, ...p }))];
}

/** What the kernel worked out from a feature list. */
export interface SolidDerived {
  /** Identifies the mesh; changes whenever the features (or the kernel) change. */
  hash: string;
  bounds: Bounds;
  volume_mm3: number;
  centerOfMass: Vec3;
  /**
   * Inertia about the centre of mass for unit density, mm⁵: [Ixx, Iyy, Izz, Ixy, Ixz, Iyz]
   * (tensor elements, axes parallel to the part's own). Multiply by the density for g·mm².
   */
  inertia?: [number, number, number, number, number, number];
  triangles: number;
}

/** A face of a solid, in the part's own frame. */
export interface FaceInfo {
  kind: 'plane' | 'cylinder' | 'other';
  /** Plane: a point in the middle of the face. Cylinder: the middle of its axis. */
  center: Vec3;
  /** Plane: the outward normal. Cylinder: the direction of its axis. Other: the outward normal in the middle. */
  axis: Vec3;
  area_mm2: number;
  /** Cylinder: its radius, and whether it is a hole (material around it) or a shaft / boss. */
  radius?: number;
  hole?: boolean;
  /** Centre of each full circular end, when both rims of a cylinder exist. */
  rims?: [Vec3, Vec3];
}

/** An edge of a solid, in the part's own frame. */
export interface EdgeInfo {
  kind: 'line' | 'circle' | 'other';
  length_mm: number;
  start: Vec3;
  end: Vec3;
  /** An interior point on the exact curve for selecting this edge in a feature. */
  pickPoint?: Vec3;
  /** Circle or arc: its centre and radius. */
  center?: Vec3;
  radius?: number;
}

/** The faces and edges of a solid, and which pieces of its display mesh belong to each. */
export interface Topology {
  faces: FaceInfo[];
  edges: EdgeInfo[];
  /** Editor snapshots only. Per face, zero-based feature paths (primary contributor first). */
  faceOwners?: number[][][];
  /** Editor snapshots only. Exact boundary edges of each face, indexing edgeRanges. */
  faceEdges?: number[][];
  /** Per face: [first index, number of indices] into the mesh's triangle indices. */
  faceRanges: [number, number][];
  /** Per edge: [first segment, number of segments] of the mesh's edge lines. */
  edgeRanges: [number, number][];
  /** Triangle indices of the mesh these ranges were made for — a different number means a different mesh. */
  indices: number;
}

export interface SolidDef {
  features: Feature[];
  /** Display colour, "#rrggbb". */
  color?: string;
  /** Display surface, independent of the manufacturing material (e.g. an illuminated diffuser). */
  material?: MaterialKind;
  derived?: SolidDerived;
}

// ───────────────────────────── validation ─────────────────────────────

const MAX_FEATURES = 300;
const MAX_DEPTH = 3;
const AXES: Axis[] = ['X', 'Y', 'Z'];
const PLANES: PlaneName[] = ['XY', 'XZ', 'YZ'];
const MODES: Mode[] = ['add', 'cut', 'intersect'];
export const MODEL_ASSET = /^[a-f0-9]{16,64}\.(step|stl)$/;

const fail = (i: number, message: string): never => {
  throw new Error(`features[${i}]: ${message}`);
};

function positive(v: unknown, i: number, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) fail(i, `${what} must be a number greater than 0.`);
  return v as number;
}

function finite(v: unknown, i: number, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(i, `${what} must be a number.`);
  return v as number;
}

function vec(v: unknown, i: number, what: string): Vec3 | undefined {
  if (v === undefined) return undefined;
  if (!isFiniteVec3(v)) fail(i, `${what} must be [x, y, z].`);
  return v as Vec3;
}

function direction(v: unknown, i: number, what: string): Vec3 | undefined {
  const d = vec(v, i, what);
  if (d && Math.hypot(...d) < 1e-9) fail(i, `${what} must not be zero.`);
  return d;
}

function oneOf<T extends string>(v: unknown, list: T[], i: number, what: string): T | undefined {
  if (v === undefined) return undefined;
  if (!list.includes(v as T)) fail(i, `${what} must be one of ${list.join(', ')}.`);
  return v as T;
}

const isPoint2 = (p: unknown): p is Vec2 => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));

function sketch(s: any, i: number): Sketch {
  if (!s || typeof s !== 'object') fail(i, 'sketch is missing.');
  if (s.at !== undefined && !isPoint2(s.at)) fail(i, 'sketch.at must be [x, y].');
  const at = s.at ? { at: s.at as Vec2 } : {};
  switch (s.type) {
    case 'rect': {
      const width = positive(s.width, i, 'sketch.width');
      const height = positive(s.height, i, 'sketch.height');
      const radius = s.radius === undefined ? 0 : finite(s.radius, i, 'sketch.radius');
      if (radius < 0 || radius > Math.min(width, height) / 2) fail(i, 'sketch.radius must be between 0 and half the shorter side.');
      return { type: 'rect', width, height, ...(radius ? { radius } : {}), ...at };
    }
    case 'circle':
      return { type: 'circle', radius: positive(s.radius, i, 'sketch.radius'), ...at };
    case 'polygon':
      if (!Array.isArray(s.points) || s.points.length < 3 || s.points.length > 4000 || !s.points.every(isPoint2)) fail(i, 'sketch.points must be 3 to 4000 [x, y] points.');
      return { type: 'polygon', points: s.points, ...at };
    case 'spline': {
      if (!Array.isArray(s.points) || !s.points.every(isPoint2)) return fail(i, 'sketch.points must contain [x, y] fit points.');
      const problem = splineProblem(s.points);
      if (problem) return fail(i, problem);
      return { type: 'spline', points: s.points, ...at };
    }
    default:
      return fail(i, `unknown sketch type "${s.type}". Use rect, circle, polygon or spline.`);
  }
}

function edges(e: any, i: number): { edges?: EdgeSelector } {
  if (e === undefined) return {};
  if (!e || typeof e !== 'object') fail(i, 'edges must be an object such as {"direction":"Z"}.');
  const out: EdgeSelector = {};
  const dir = oneOf(e.direction, AXES, i, 'edges.direction');
  const plane = oneOf(e.plane, PLANES, i, 'edges.plane');
  if (dir) out.direction = dir;
  if (plane) {
    out.plane = plane;
    out.at = e.at === undefined ? 0 : finite(e.at, i, 'edges.at');
  }
  const near = vec(e.near, i, 'edges.near');
  if (near) out.near = near;
  return Object.keys(out).length ? { edges: out } : {};
}

function holeProfile(raw: any, diameter: number, depth: number | undefined, i: number): HoleProfile | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object') return fail(i, 'profile must specify counterbore, countersink or tapped.');
  if (raw.type === 'tapped') {
    if (typeof raw.thread !== 'string' || raw.thread.length > 40) return fail(i, 'profile.thread must be a metric thread such as M3 or M8x1.');
    let thread: ReturnType<typeof parseThread>;
    try { thread = parseThread(raw.thread); }
    catch (error) { return fail(i, (error as Error).message); }
    if (Math.abs(thread.nominal - diameter) > 1e-9) fail(i, `a ${thread.name} tapped hole uses its nominal diameter Ø${thread.nominal}.`);
    const tapDepth = raw.depth === undefined ? undefined : positive(raw.depth, i, 'profile.depth');
    if (depth !== undefined && tapDepth !== undefined && tapDepth > depth) fail(i, 'the thread cannot be deeper than the bore.');
    const representation = oneOf(raw.representation, ['tap-drill', 'modeled'] as const, i, 'profile.representation');
    return { type: 'tapped', thread: thread.name, ...(tapDepth !== undefined ? { depth: tapDepth } : {}), ...(representation ? { representation } : {}) };
  }
  if (raw.type !== 'counterbore' && raw.type !== 'countersink') return fail(i, 'profile.type must be counterbore, countersink or tapped.');
  const opening = positive(raw.diameter, i, 'profile.diameter');
  if (opening <= diameter) fail(i, 'profile.diameter must be larger than the drilled diameter.');
  const profile: HoleProfile = raw.type === 'counterbore'
    ? { type: 'counterbore', diameter: opening, depth: positive(raw.depth, i, 'profile.depth') }
    : { type: 'countersink', diameter: opening, angle: positive(raw.angle, i, 'profile.angle') };
  if (profile.type === 'countersink' && profile.angle >= 180) fail(i, 'profile.angle must be less than 180°.');
  const seatDepth = holeSeatDepth(diameter, profile);
  if (!Number.isFinite(seatDepth) || (depth !== undefined && seatDepth >= depth)) fail(i, 'the recess must fit inside the drilled depth.');
  return profile;
}

/** Validates untrusted feature data (MCP input, project files) and returns a clean list. */
export function normalizeFeatures(raw: unknown): Feature[] {
  return featureList(raw, { left: MAX_FEATURES }, 1);
}

/** `budget` is shared by every nested list, so sub-bodies cannot multiply the limit. */
function featureList(raw: unknown, budget: { left: number }, depth: number): Feature[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('features must be a non-empty list.');
  if ((budget.left -= raw.length) < 0) throw new Error(`A part is limited to ${MAX_FEATURES} features.`);
  return raw.map((f: any, i): Feature => {
    if (!f || typeof f !== 'object') fail(i, 'must be an object with an "op".');
    const mode = oneOf(f.mode, MODES, i, 'mode');
    const m = mode && mode !== 'add' ? { mode } : {};
    switch (f.op) {
      case 'box': {
        const size = vec(f.size, i, 'size');
        if (!size || size.some((n) => n <= 0)) fail(i, 'size must be [x, y, z] with positive numbers.');
        const center = vec(f.center, i, 'center');
        return { op: 'box', size: size!, ...(center ? { center } : {}), ...m };
      }
      case 'cylinder': {
        const base = vec(f.base, i, 'base');
        const axis = direction(f.axis, i, 'axis');
        return { op: 'cylinder', radius: positive(f.radius, i, 'radius'), height: positive(f.height, i, 'height'), ...(base ? { base } : {}), ...(axis ? { axis } : {}), ...m };
      }
      case 'sphere': {
        const center = vec(f.center, i, 'center');
        return { op: 'sphere', radius: positive(f.radius, i, 'radius'), ...(center ? { center } : {}), ...m };
      }
      case 'body': {
        if (depth >= MAX_DEPTH) fail(i, `bodies can be nested ${MAX_DEPTH} deep at most.`);
        try {
          return { op: 'body', features: featureList(f.features, budget, depth + 1), ...m };
        } catch (e) {
          return fail(i, `in this body, ${(e as Error).message}`);
        }
      }
      case 'extrude': {
        const height = finite(f.height, i, 'height');
        if (height === 0) fail(i, 'height must not be 0.');
        const plane = oneOf(f.plane, PLANES, i, 'plane');
        return { op: 'extrude', sketch: sketch(f.sketch, i), height, ...(plane ? { plane } : {}), ...(f.offset !== undefined ? { offset: finite(f.offset, i, 'offset') } : {}), ...m };
      }
      case 'revolve': {
        const angle = f.angle === undefined ? undefined : positive(f.angle, i, 'angle');
        if (angle !== undefined && angle > 360) fail(i, 'angle must be at most 360.');
        return { op: 'revolve', sketch: sketch(f.sketch, i), ...(angle !== undefined ? { angle } : {}), ...m };
      }
      case 'hole': {
        const at = vec(f.at, i, 'at');
        if (!at) fail(i, 'at must be [x, y, z].');
        const axis = direction(f.axis, i, 'axis');
        const diameter = positive(f.diameter, i, 'diameter');
        const depth = f.depth === undefined ? undefined : positive(f.depth, i, 'depth');
        const profile = holeProfile(f.profile, diameter, depth, i);
        const entry = oneOf(f.entry, ['face'] as const, i, 'entry');
        let preset: HolePreset | undefined;
        try { preset = f.preset === undefined ? undefined : normalizeHolePreset(f.preset, diameter, profile); }
        catch (e) { return fail(i, (e as Error).message); }
        const positions = f.positions === undefined ? [] : f.positions;
        if (!Array.isArray(positions) || (budget.left -= positions.length) < 0) return fail(i, 'hole positions must be an array within the 300-operation limit.');
        const seen = [{ at: at!, axis: axis ?? [0, 0, -1] as Vec3 }];
        const extra = positions.map((p, j) => {
          const point = vec(p?.at, i, `positions[${j}].at`), override = direction(p?.axis, i, `positions[${j}].axis`);
          if (!point) return fail(i, `positions[${j}].at must be [x, y, z].`);
          const dir = override ?? seen[0].axis;
          if (seen.some((other) => Math.hypot(...point.map((v, k) => v - other.at[k])) < 1e-6 &&
            Math.abs(dir.reduce((sum, v, k) => sum + v * other.axis[k], 0)) >= (1 - 1e-8) * Math.hypot(...dir) * Math.hypot(...other.axis))) return fail(i, `positions[${j}] duplicates a hole position.`);
          seen.push({ at: point, axis: dir });
          return { at: point, ...(override ? { axis: override } : {}) };
        });
        return { op: 'hole', diameter, at: at!, ...(axis ? { axis } : {}), ...(entry ? { entry } : {}), ...(depth !== undefined ? { depth } : {}), ...(profile ? { profile } : {}), ...(preset ? { preset } : {}), ...(extra.length ? { positions: extra } : {}) };
      }
      case 'externalThread': {
        const at = vec(f.at, i, 'at'), axis = direction(f.axis, i, 'axis');
        if (!at || !axis) return fail(i, 'externalThread needs a shaft end at and its inward axis.');
        if (typeof f.thread !== 'string' || f.thread.length > 40) return fail(i, 'thread must be a metric designation.');
        let thread: string;
        try { thread = parseThread(f.thread).name; } catch (e) { return fail(i, (e as Error).message); }
        const representation = oneOf(f.representation, ['cosmetic', 'modeled'] as const, i, 'representation');
        return { op: 'externalThread', thread, at, axis, length: positive(f.length, i, 'length'), ...(representation ? { representation } : {}) };
      }
      case 'fillet':
        return { op: 'fillet', radius: positive(f.radius, i, 'radius'), ...edges(f.edges, i) };
      case 'chamfer':
        return { op: 'chamfer', distance: positive(f.distance, i, 'distance'), ...edges(f.edges, i) };
      case 'shell': {
        const open = oneOf(f.open, PLANES, i, 'open');
        if (!open) fail(i, 'open must name the plane of the face to leave open: XY, XZ or YZ.');
        return { op: 'shell', thickness: positive(f.thickness, i, 'thickness'), open: open!, at: finite(f.at, i, 'at') };
      }
      case 'translate': {
        const by = vec(f.by, i, 'by');
        if (!by) fail(i, 'by must be [x, y, z].');
        return { op: 'translate', by: by! };
      }
      case 'rotate': {
        const axis = direction(f.axis, i, 'axis');
        const about = vec(f.about, i, 'about');
        return { op: 'rotate', angle: finite(f.angle, i, 'angle'), ...(axis ? { axis } : {}), ...(about ? { about } : {}) };
      }
      case 'step':
        if (typeof f.asset !== 'string' || !MODEL_ASSET.test(f.asset)) fail(i, 'asset must be a STEP or STL asset name produced by import_step.');
        return { op: 'step', asset: f.asset, ...m };
      default:
        return fail(i, `unknown op "${f.op}". Use box, cylinder, sphere, extrude, revolve, hole, externalThread, fillet, chamfer, shell, translate, rotate, step or body.`);
    }
  });
}

/** STEP assets a feature list needs, sub-bodies included. */
export const stepAssets = (features: Feature[]): string[] => [
  ...new Set(features.flatMap((f): string[] => (f.op === 'step' ? [f.asset] : f.op === 'body' ? stepAssets(f.features) : []))),
];
