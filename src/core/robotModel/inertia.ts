import { poseMatrix } from '../math';
import type { ModuleDef, Primitive, Vec3 } from '../types';

/**
 * Mass, centre of mass and inertia tensor: of one part (from the kernel's measurement of its solid, or from its simple
 * shapes as solids of one density), and of several parts together. Tensors are [Ixx, Iyy, Izz, Ixy, Ixz, Iyz], tensor
 * elements (Ixy = −∫xy dm), about the centre of mass.
 */

export type Sym = [number, number, number, number, number, number];
/** A rotation as a 3 × 3 matrix, row by row. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export interface MassProps {
  /** kg */
  mass: number;
  /** mm, in the frame it was measured in */
  com: Vec3;
  /** kg·mm², about `com`, axes of that frame */
  inertia: Sym;
}

/** The rotation part of a pose (Euler XYZ, degrees). */
export function rotation3(rotation: Vec3 = [0, 0, 0]): Mat3 {
  const e = poseMatrix([0, 0, 0], rotation).elements; // column-major
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
}

export const apply3 = (r: Mat3, v: Vec3): Vec3 => [r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[3] * v[0] + r[4] * v[1] + r[5] * v[2], r[6] * v[0] + r[7] * v[1] + r[8] * v[2]];

const full = (s: Sym): number[] => [s[0], s[3], s[4], s[3], s[1], s[5], s[4], s[5], s[2]];

/** R · I · Rᵀ: a tensor told in the axes of another frame. */
export function rotateTensor(r: Mat3, s: Sym): Sym {
  const m = full(s);
  const ri = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) ri[i * 3 + j] += r[i * 3 + k] * m[k * 3 + j];
  const out = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) out[i * 3 + j] += ri[i * 3 + k] * r[j * 3 + k];
  return [out[0], out[4], out[8], out[1], out[2], out[5]];
}

/** Masses (or volumes) with their centres and tensors, put together about their common centre (the parallel axis theorem). */
export function combine(items: readonly MassProps[]): MassProps {
  const mass = items.reduce((n, i) => n + i.mass, 0);
  if (!(mass > 0)) return { mass: 0, com: items[0]?.com ?? [0, 0, 0], inertia: [0, 0, 0, 0, 0, 0] };
  const com: Vec3 = [0, 1, 2].map((a) => items.reduce((n, i) => n + i.mass * i.com[a], 0) / mass) as Vec3;
  const inertia: Sym = [0, 0, 0, 0, 0, 0];
  for (const i of items) {
    const [x, y, z] = [i.com[0] - com[0], i.com[1] - com[1], i.com[2] - com[2]];
    const m = i.mass;
    inertia[0] += i.inertia[0] + m * (y * y + z * z);
    inertia[1] += i.inertia[1] + m * (x * x + z * z);
    inertia[2] += i.inertia[2] + m * (x * x + y * y);
    inertia[3] += i.inertia[3] - m * x * y;
    inertia[4] += i.inertia[4] - m * x * z;
    inertia[5] += i.inertia[5] - m * y * z;
  }
  return { mass, com, inertia };
}

/** Area, centroid and second moments (∫x², ∫y², ∫xy about the origin) of a polygon, positive whichever way it runs. */
function polygon(points: readonly (readonly number[])[]): { a: number; cx: number; cy: number; xx: number; yy: number; xy: number } {
  let a = 0, cx = 0, cy = 0, xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
    xx += (x0 * x0 + x0 * x1 + x1 * x1) * c;
    yy += (y0 * y0 + y0 * y1 + y1 * y1) * c;
    xy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c;
  }
  const s = Math.sign(a) || 1;
  a = (a / 2) * s;
  return a > 0 ? { a, cx: (cx * s) / (6 * a), cy: (cy * s) / (6 * a), xx: (xx * s) / 12, yy: (yy * s) / 12, xy: (xy * s) / 24 } : { a: 0, cx: 0, cy: 0, xx: 0, yy: 0, xy: 0 };
}

/** Volume (as mass), centroid and tensor of a primitive of unit density, in its own frame. */
function shapeProps(p: Primitive): MassProps | null {
  const s = p.shape;
  switch (s.type) {
    case 'box': {
      const [a, b, c] = s.size.map(Math.abs);
      const v = a * b * c;
      return { mass: v, com: [0, 0, 0], inertia: [(v * (b * b + c * c)) / 12, (v * (a * a + c * c)) / 12, (v * (a * a + b * b)) / 12, 0, 0, 0] };
    }
    case 'cylinder': {
      const r1 = Math.abs(s.radius), r2 = Math.abs(s.radiusTop ?? s.radius), h = Math.abs(s.height);
      const k = r1 * r1 + r1 * r2 + r2 * r2;
      const v = (Math.PI * h * k) / 3;
      if (!(v > 0)) return null;
      // A frustum's centre lies nearer its wide end; its spin about its axis is exact, across it as a cylinder of the same spin.
      const zc = (h * (r1 * r1 + 2 * r1 * r2 + 3 * r2 * r2)) / (4 * k) - h / 2;
      const zz = r1 === r2 ? (v * r1 * r1) / 2 : ((3 * v) / 10) * ((r1 ** 5 - r2 ** 5) / (r1 ** 3 - r2 ** 3));
      const xx = zz / 2 + (v * h * h) / 12;
      return { mass: v, com: [0, 0, zc], inertia: [xx, xx, zz, 0, 0, 0] };
    }
    case 'tube': {
      const R = Math.abs(s.outerRadius), r = Math.min(Math.abs(s.innerRadius), R), h = Math.abs(s.height);
      const v = Math.PI * (R * R - r * r) * h;
      const zz = (v * (R * R + r * r)) / 2;
      return { mass: v, com: [0, 0, 0], inertia: [zz / 2 + (v * h * h) / 12, zz / 2 + (v * h * h) / 12, zz, 0, 0, 0] };
    }
    case 'sphere': {
      const r = Math.abs(s.radius);
      const v = (4 / 3) * Math.PI * r ** 3;
      const i = 0.4 * v * r * r;
      return { mass: v, com: [0, 0, 0], inertia: [i, i, i, 0, 0, 0] };
    }
    case 'extrude': {
      const h = Math.abs(s.height);
      const outer = polygon(s.points);
      const holes = [
        ...(s.circles ?? []).map(([x, y, r]) => {
          const a = Math.PI * r * r;
          return { a, cx: x, cy: y, xx: a * (r * r / 4 + x * x), yy: a * (r * r / 4 + y * y), xy: a * x * y };
        }),
        ...(s.holes ?? []).map(polygon),
      ];
      const a = outer.a - holes.reduce((n, x) => n + x.a, 0);
      if (!(a > 0) || !(h > 0)) return null;
      const cx = (outer.a * outer.cx - holes.reduce((n, x) => n + x.a * x.cx, 0)) / a;
      const cy = (outer.a * outer.cy - holes.reduce((n, x) => n + x.a * x.cy, 0)) / a;
      // ∫x², ∫y², ∫xy over the section (a hole taken away), then about its centroid.
      const xx = outer.xx - holes.reduce((n, x) => n + x.xx, 0) - a * cx * cx;
      const yy = outer.yy - holes.reduce((n, x) => n + x.yy, 0) - a * cy * cy;
      const xy = outer.xy - holes.reduce((n, x) => n + x.xy, 0) - a * cx * cy;
      const v = a * h;
      return { mass: v, com: [cx, cy, 0], inertia: [h * yy + (v * h * h) / 12, h * xx + (v * h * h) / 12, h * (xx + yy), -h * xy, 0, 0] };
    }
  }
}

/** A part's own mass properties, in its own frame — or null when nothing says what it weighs or how its mass lies. */
export function partMass(def: ModuleDef): MassProps | null {
  if (!massOf.has(def)) massOf.set(def, ownMass(def));
  return massOf.get(def)!;
}

const massOf = new WeakMap<ModuleDef, MassProps | null>();

function ownMass(def: ModuleDef): MassProps | null {
  const mass = (def.mass_g ?? 1) / 1000;
  const d = def.solid?.derived;
  // The kernel measured the solid itself: its inertia is for unit density (mm⁵), so it is scaled by the part's own density.
  if (d && d.volume_mm3 > 0 && d.inertia) return { mass, com: d.centerOfMass, inertia: d.inertia.map((i) => (i * mass) / d.volume_mm3) as Sym };
  const pieces = def.geometry.primitives.flatMap((p): MassProps[] => {
    const own = shapeProps(p);
    if (!own) return [];
    const r = rotation3(p.rotation);
    const at = apply3(r, own.com);
    const pos = p.position ?? [0, 0, 0];
    return [{ mass: own.mass, com: [at[0] + pos[0], at[1] + pos[1], at[2] + pos[2]], inertia: rotateTensor(r, own.inertia) }];
  });
  const total = combine(pieces);
  if (!(total.mass > 0)) return d ? { mass, com: d.centerOfMass, inertia: [0, 0, 0, 0, 0, 0] } : null;
  const k = mass / total.mass;
  return { mass, com: total.com, inertia: total.inertia.map((i) => i * k) as Sym };
}
