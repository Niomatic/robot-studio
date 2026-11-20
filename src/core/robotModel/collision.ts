import { Quaternion, Vector3 } from 'three';
import { geometryBounds } from '../geometry';
import { quatFromEulerDeg } from '../math';
import type { Bounds, ModuleDef, Primitive, Vec3 } from '../types';
import { convexHull } from './hull';
import type { KernelMesh, ShapeSource } from './types';

/**
 * What a part collides as, in its own frame and in millimetres: its own simple shapes where they describe it (a box
 * as a box, a cylinder as a cylinder), a convex hull where they do not — its solid's for a part made here, its shapes'
 * together for a part drawn with many of them — and, for a foot, a rounded shape that sits where its sole does.
 */

/** A part drawn with more simple shapes than this collides as their hull: a board of pins is one slab, not seventy boxes. */
const MAX_PRIMITIVES = 6;
/** A shape thinner than this has nothing to collide with. */
const MIN_MM = 0.2;
const RIM = 16;

export type PartShapeKind =
  | { type: 'box'; half: Vec3 }
  | { type: 'cylinder'; radius: number; half: number }
  | { type: 'sphere'; radius: number }
  | { type: 'capsule'; radius: number; half: number }
  | { type: 'mesh'; key: string; mesh: KernelMesh };

export interface PartShape {
  shape: PartShapeKind;
  pos: Vec3;
  quat: Quaternion;
  source: ShapeSource;
}

const IDENTITY = new Quaternion();

/** Points on the surface of a simple shape, in the part's frame: what a hull over several of them is made from. */
function samplePoints(p: Primitive): number[] {
  const s = p.shape;
  const local: number[] = [];
  const rim = (r: number, z: number) => {
    for (let i = 0; i < RIM; i++) local.push(r * Math.cos((2 * Math.PI * i) / RIM), r * Math.sin((2 * Math.PI * i) / RIM), z);
  };
  switch (s.type) {
    case 'box':
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) local.push((x * s.size[0]) / 2, (y * s.size[1]) / 2, (z * s.size[2]) / 2);
      break;
    case 'cylinder':
      rim(s.radius, -s.height / 2);
      rim(s.radiusTop ?? s.radius, s.height / 2);
      break;
    case 'tube':
      rim(s.outerRadius, -s.height / 2);
      rim(s.outerRadius, s.height / 2);
      break;
    case 'sphere':
      for (let i = 0; i < 26; i++) {
        const [x, y, z] = [((i % 3) - 1), ((Math.floor(i / 3) % 3) - 1), (Math.floor(i / 9) - 1)];
        const n = Math.hypot(x, y, z) || 1;
        local.push((s.radius * x) / n, (s.radius * y) / n, (s.radius * z) / n);
      }
      break;
    case 'extrude':
      for (const z of [-Math.abs(s.height) / 2, Math.abs(s.height) / 2]) for (const [x, y] of s.points) local.push(x, y, z);
      break;
  }
  const q = quatFromEulerDeg(p.rotation ?? [0, 0, 0]);
  const at = p.position ?? [0, 0, 0];
  const out: number[] = [];
  for (let i = 0; i < local.length; i += 3) {
    const r = applyQuat(q, [local[i], local[i + 1], local[i + 2]]);
    out.push(r[0] + at[0], r[1] + at[1], r[2] + at[2]);
  }
  return out;
}

export function applyQuat(q: Quaternion, v: Vec3): Vec3 {
  // v + 2w(u × v) + 2u × (u × v), u the vector part.
  const [x, y, z] = v;
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  return [x + q.w * tx + (q.y * tz - q.z * ty), y + q.w * ty + (q.z * tx - q.x * tz), z + q.w * tz + (q.x * ty - q.y * tx)];
}

/** One simple shape as what it collides as; null when it is too thin to collide with anything. */
function primitiveShape(def: ModuleDef, p: Primitive, i: number): PartShape | null {
  const s = p.shape;
  const pos = p.position ?? [0, 0, 0];
  const quat = quatFromEulerDeg(p.rotation ?? [0, 0, 0]);
  const hull = (): PartShape | null => {
    const mesh = convexHull(samplePoints({ ...p, position: [0, 0, 0], rotation: [0, 0, 0] }), MIN_MM);
    return mesh ? { shape: { type: 'mesh', key: `${def.id}#${i}`, mesh }, pos, quat, source: 'primitive' } : null;
  };
  switch (s.type) {
    case 'box':
      return s.size.every((n) => Math.abs(n) >= MIN_MM) ? { shape: { type: 'box', half: s.size.map((n) => Math.abs(n) / 2) as Vec3 }, pos, quat, source: 'primitive' } : null;
    case 'cylinder':
      if (s.height < MIN_MM) return null;
      if ((s.radiusTop ?? s.radius) !== s.radius) return hull();
      return s.radius >= MIN_MM / 2 ? { shape: { type: 'cylinder', radius: s.radius, half: s.height / 2 }, pos, quat, source: 'primitive' } : null;
    case 'tube':
      // Hollow as drawn, solid as it collides: what goes into its bore is mated there, and a mate's two sides do not collide.
      return s.height >= MIN_MM && s.outerRadius >= MIN_MM / 2 ? { shape: { type: 'cylinder', radius: s.outerRadius, half: s.height / 2 }, pos, quat, source: 'primitive' } : null;
    case 'sphere':
      return s.radius >= MIN_MM / 2 ? { shape: { type: 'sphere', radius: s.radius }, pos, quat, source: 'primitive' } : null;
    case 'extrude':
      return Math.abs(s.height) >= MIN_MM ? hull() : null;
  }
}

/** A box the size of `b`: what stands in for a part whose real shape is not at hand. */
export function boundsBox(b: Bounds, source: ShapeSource): PartShape {
  const half = [0, 1, 2].map((i) => Math.max((b.max[i] - b.min[i]) / 2, 0.05)) as Vec3;
  const pos = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2) as Vec3;
  return { shape: { type: 'box', half }, pos, quat: IDENTITY.clone(), source };
}

/** The bounds of a part in its own frame: its solid's as the kernel measured them, else its simple shapes'. */
const boundsOf = new WeakMap<ModuleDef, Bounds>();
export function ownBounds(def: ModuleDef): Bounds {
  let b = boundsOf.get(def);
  if (!b) boundsOf.set(def, (b = def.solid?.derived?.bounds ?? geometryBounds(def.geometry)));
  return b;
}

/**
 * What a part collides as. A part made here is the hull of its solid (`hull`, from the kernel); without one it stands in as its
 * box. A part from the catalogue is its own simple shapes, or their hull when it is drawn with many.
 */
export function partShapes(def: ModuleDef, hull: KernelMesh | undefined): PartShape[] {
  // A module is the same object for as long as it does not change (core/share.ts): its shapes are worked out once.
  const known = shapesOf.get(def);
  if (known && known.hull === hull) return known.shapes;
  const shapes = ownShapes(def, hull);
  shapesOf.set(def, { hull, shapes });
  return shapes;
}

const shapesOf = new WeakMap<ModuleDef, { hull: KernelMesh | undefined; shapes: PartShape[] }>();

function ownShapes(def: ModuleDef, hull: KernelMesh | undefined): PartShape[] {
  if (def.solid) {
    if (hull) return [{ shape: { type: 'mesh', key: def.id, mesh: hull }, pos: [0, 0, 0], quat: IDENTITY.clone(), source: 'hull' }];
    return [boundsBox(ownBounds(def), 'box')];
  }
  const prims = def.geometry.primitives;
  if (prims.length > MAX_PRIMITIVES) {
    const mesh = convexHull(prims.flatMap(samplePoints), MIN_MM);
    return mesh ? [{ shape: { type: 'mesh', key: `${def.id}#all`, mesh }, pos: [0, 0, 0], quat: IDENTITY.clone(), source: 'hull' }] : [boundsBox(ownBounds(def), 'box')];
  }
  return prims.flatMap((p, i) => primitiveShape(def, p, i) ?? []);
}

/**
 * A foot: a rounded shape that rests where the part's sole does. `down` is the part's own axis (0, 1 or 2) that points most
 * nearly down in the world, `sign` whether its negative end (−1) or its positive end (+1) is the sole. A sole about as long
 * as it is wide is a sphere; a longer one a capsule along its length. Its radius is half the sole's width, no more than the
 * part is high.
 */
export function footShape(b: Bounds, down: number, sign: number): PartShape {
  const across = [0, 1, 2].filter((i) => i !== down);
  const size = across.map((i) => b.max[i] - b.min[i]);
  const tall = b.max[down] - b.min[down];
  const [short, long] = size[0] <= size[1] ? [0, 1] : [1, 0];
  const radius = Math.max(0.5, Math.min(size[short] / 2, tall));
  const pos: Vec3 = [0, 0, 0];
  for (const i of across) pos[i] = (b.min[i] + b.max[i]) / 2;
  pos[down] = sign < 0 ? b.min[down] + radius : b.max[down] - radius;
  const half = Math.max(0, size[long] / 2 - radius);
  if (half < radius * 0.3) return { shape: { type: 'sphere', radius }, pos, quat: IDENTITY.clone(), source: 'foot' };
  // A capsule runs along its own Z: turn Z onto the sole's long axis.
  const axis: Vec3 = [0, 0, 0];
  axis[across[long]] = 1;
  const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...axis));
  return { shape: { type: 'capsule', radius, half }, pos, quat, source: 'foot' };
}
