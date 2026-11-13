import { Matrix4, Vector3 } from 'three';
import { poseMatrix } from './math';
import type { Bounds, Geometry, ModuleDef, PartInstance, Primitive, Shape, Vec3 } from './types';

/** Half extents of a primitive's own axis-aligned box (before its pose is applied). */
export function shapeHalfExtents(shape: Shape): { center: Vec3; half: Vec3 } {
  switch (shape.type) {
    case 'box':
      return { center: [0, 0, 0], half: [shape.size[0] / 2, shape.size[1] / 2, shape.size[2] / 2] };
    case 'cylinder': {
      const r = Math.max(shape.radius, shape.radiusTop ?? shape.radius);
      return { center: [0, 0, 0], half: [r, r, shape.height / 2] };
    }
    case 'tube':
      return { center: [0, 0, 0], half: [shape.outerRadius, shape.outerRadius, shape.height / 2] };
    case 'sphere':
      return { center: [0, 0, 0], half: [shape.radius, shape.radius, shape.radius] };
    case 'extrude': {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of shape.points) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      if (!Number.isFinite(minX)) return { center: [0, 0, 0], half: [0, 0, shape.height / 2] };
      return {
        center: [(minX + maxX) / 2, (minY + maxY) / 2, 0],
        half: [(maxX - minX) / 2, (maxY - minY) / 2, shape.height / 2],
      };
    }
  }
}

const CORNERS: Vec3[] = [
  [-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1],
];

export function emptyBounds(): Bounds {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}

export function isEmptyBounds(b: Bounds): boolean {
  return !Number.isFinite(b.min[0]);
}

function expand(b: Bounds, p: Vector3): void {
  if (p.x < b.min[0]) b.min[0] = p.x;
  if (p.y < b.min[1]) b.min[1] = p.y;
  if (p.z < b.min[2]) b.min[2] = p.z;
  if (p.x > b.max[0]) b.max[0] = p.x;
  if (p.y > b.max[1]) b.max[1] = p.y;
  if (p.z > b.max[2]) b.max[2] = p.z;
}

function expandPrimitive(b: Bounds, prim: Primitive, parent?: Matrix4): void {
  const { center, half } = shapeHalfExtents(prim.shape);
  const m = poseMatrix(prim.position, prim.rotation);
  if (parent) m.premultiply(parent);
  const p = new Vector3();
  for (const c of CORNERS) {
    p.set(center[0] + c[0] * half[0], center[1] + c[1] * half[1], center[2] + c[2] * half[2]).applyMatrix4(m);
    expand(b, p);
  }
}

/** Bounds of a geometry in module space, optionally transformed by `parent`. */
export function geometryBounds(geometry: Geometry, parent?: Matrix4): Bounds {
  const b = emptyBounds();
  for (const prim of geometry.primitives) expandPrimitive(b, prim, parent);
  if (isEmptyBounds(b)) return { min: [0, 0, 0], max: [0, 0, 0] };
  return b;
}

export function partWorldBounds(def: ModuleDef, part: Pick<PartInstance, 'position' | 'rotation'>): Bounds {
  return geometryBounds(def.geometry, poseMatrix(part.position, part.rotation));
}

export function unionBounds(list: Bounds[]): Bounds | null {
  if (!list.length) return null;
  const b = emptyBounds();
  for (const o of list) {
    for (let i = 0; i < 3; i++) {
      if (o.min[i] < b.min[i]) b.min[i] = o.min[i];
      if (o.max[i] > b.max[i]) b.max[i] = o.max[i];
    }
  }
  return b;
}

export function boundsSize(b: Bounds): Vec3 {
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}

/** Overlap depth of two boxes on every axis; null when they do not intersect. */
export function boundsOverlap(a: Bounds, b: Bounds): Vec3 | null {
  const o: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const d = Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]);
    if (d <= 0) return null;
    o[i] = d;
  }
  return o;
}

/** Courtyard of a module on a PCB: explicit footprint, else the XY extent of its geometry. */
export function footprintSize(def: ModuleDef): { width: number; height: number } {
  if (def.footprint) return def.footprint;
  const b = geometryBounds(def.geometry);
  return { width: Math.max(2, b.max[0] - b.min[0]), height: Math.max(2, b.max[1] - b.min[1]) };
}
