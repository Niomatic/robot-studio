import { Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import type { KernelMesh } from './types';

/**
 * A cheap convex hull of a solid, for collision: the points of the solid that lie furthest out in a fixed set of
 * directions — every axis, every corner, and a spread of others — and the hull of those. It never reaches beyond the
 * solid (each of its corners is a point of it), so it never claims a touch that is not there; it misses at most the
 * rounding between two directions. At most 98 corners, whatever the size of the mesh: MuJoCo's collision cost grows
 * with them.
 */

const SPREAD = 84;

/** The directions: ±X, ±Y, ±Z, the eight corners of a cube, and a Fibonacci spread over the sphere. */
const DIRECTIONS: readonly [number, number, number][] = (() => {
  const out: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push([x / Math.sqrt(3), y / Math.sqrt(3), z / Math.sqrt(3)]);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < SPREAD; i++) {
    const z = 1 - (2 * (i + 0.5)) / SPREAD;
    const r = Math.sqrt(1 - z * z);
    out.push([Math.cos(golden * i) * r, Math.sin(golden * i) * r, z]);
  }
  return out;
})();

/** The points of a cloud (x y z, …) that lie furthest out in each direction, each once. */
export function supportPoints(positions: ArrayLike<number>): Vector3[] {
  // Flat arrays and no allocation in the loop: a board of 30 000 vertices is gone through 98 times.
  const count = DIRECTIONS.length;
  const at = new Int32Array(count).fill(-1);
  const far = new Float64Array(count).fill(-Infinity);
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    for (let k = 0, o = 0; k < count; k++, o += 3) {
      const d = FLAT[o] * x + FLAT[o + 1] * y + FLAT[o + 2] * z;
      if (d > far[k]) {
        far[k] = d;
        at[k] = i;
      }
    }
  }
  const seen = new Set<number>();
  const out: Vector3[] = [];
  for (const i of at) if (i >= 0 && !seen.has(i)) {
    seen.add(i);
    out.push(new Vector3(positions[i], positions[i + 1], positions[i + 2]));
  }
  return out;
}

const FLAT = Float64Array.from(DIRECTIONS.flat());

/** The convex hull of a cloud of points as a triangle mesh, or null when the points span no volume (a flat or a thin cloud). */
export function convexHull(positions: ArrayLike<number>, minThickness = 0.05): KernelMesh | null {
  const points = supportPoints(positions);
  if (points.length < 4) return null;
  // A cloud thinner than this in any direction has no volume to collide with: the caller stands a box in for it.
  for (const [a, b, c] of DIRECTIONS.slice(0, 6)) {
    const extent = Math.max(...points.map((p) => a * p.x + b * p.y + c * p.z)) + Math.max(...points.map((p) => -(a * p.x + b * p.y + c * p.z)));
    if (extent < minThickness) return null;
  }
  let hull: ConvexHull;
  try {
    hull = new ConvexHull().setFromPoints(points);
  } catch {
    return null;
  }
  const index = new Map<Vector3, number>();
  const vertices: number[] = [];
  const triangles: number[] = [];
  const at = (p: Vector3): number => {
    let i = index.get(p);
    if (i === undefined) {
      i = vertices.length / 3;
      index.set(p, i);
      vertices.push(p.x, p.y, p.z);
    }
    return i;
  };
  for (const face of hull.faces) {
    // A face is a loop of half-edges (three for a triangle, more where points lie in one plane): a fan of triangles.
    const loop: number[] = [];
    let edge = face.edge;
    do {
      loop.push(at(edge.head().point));
      edge = edge.next;
    } while (edge !== face.edge && loop.length < 64);
    for (let k = 1; k + 1 < loop.length; k++) triangles.push(loop[0], loop[k], loop[k + 1]);
  }
  return triangles.length >= 12 ? { positions: new Float32Array(vertices), indices: new Uint32Array(triangles) } : null;
}
