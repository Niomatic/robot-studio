import type { Vec3 } from './types';

/**
 * A solid as a grid of distances to its surface: negative inside, positive outside. A
 * point is answered by reading eight numbers, which is what lets a wire of hundreds of
 * points be kept out of dozens of solids many times a second (core/wirePhysics.ts).
 * It is as exact as its cells are small; what must be exact asks the mesh (meshField.ts).
 */
export interface DistanceField {
  /** Corner of the grid, and the size of a cell (mm). */
  origin: Vec3;
  cell: number;
  /** Grid points along x, y and z. */
  size: [number, number, number];
  /** Distance at every grid point, x fastest. */
  data: Float32Array;
}

/** Beyond this far from the surface the grid only says "far": no wire is thicker than this. */
const BAND_MM = 6;

/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
function distance2(px: number, py: number, pz: number, P: Float32Array, a: number, b: number, c: number): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2];
  const abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az;
  const acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  let v = 0;
  let w = 0;
  if (!(d1 <= 0 && d2 <= 0)) {
    const bpx = px - P[b], bpy = py - P[b + 1], bpz = pz - P[b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
      else {
        const cpx = px - P[c], cpy = py - P[c + 1], cpz = pz - P[c + 2];
        const d5 = abx * cpx + aby * cpy + abz * cpz;
        const d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) w = 1;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
              w = (d4 - d3) / (d4 - d3 + (d5 - d6));
              v = 1 - w;
            } else {
              const denom = 1 / (va + vb + vc);
              v = vb * denom;
              w = vc * denom;
            }
          }
        }
      }
    }
  }
  const dx = apx - abx * v - acx * w, dy = apy - aby * v - acy * w, dz = apz - abz * v - acz * w;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * The distance grid of a closed triangle mesh. Near the surface every grid point holds its
 * true distance (each triangle is measured against the points around it); which side a
 * point is on comes from counting crossings along each row of the grid; deep inside, where
 * no triangle was near, the distance is carried inwards from point to point.
 */
export function distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell = 1.5): DistanceField {
  const { positions: P, indices } = mesh;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
    if (P[i + k] < min[k]) min[k] = P[i + k];
    if (P[i + k] > max[k]) max[k] = P[i + k];
  }
  const origin: Vec3 = [min[0] - BAND_MM, min[1] - BAND_MM, min[2] - BAND_MM];
  const size: [number, number, number] = [0, 1, 2].map((k) => Math.max(2, Math.ceil((max[k] - min[k] + 2 * BAND_MM) / cell) + 1)) as [number, number, number];
  const [nx, ny, nz] = size;
  const data = new Float32Array(nx * ny * nz).fill(BAND_MM * BAND_MM);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  // ── near the surface: every triangle against the grid points around it (squared distances for now)
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor((Math.min(P[a + k], P[b + k], P[c + k]) - BAND_MM - origin[k]) / cell)));
    const hi = [0, 1, 2].map((k) => Math.min(size[k] - 1, Math.ceil((Math.max(P[a + k], P[b + k], P[c + k]) + BAND_MM - origin[k]) / cell)));
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const d = distance2(origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell, P, a, b, c);
      const index = at(i, j, k);
      if (d < data[index]) data[index] = d;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.sqrt(data[i]);

  // ── inside or outside: along every row in x, the surface is crossed an odd number of times to get inside
  const inside = new Uint8Array(data.length);
  const crossings: number[][] = Array.from({ length: ny * nz }, () => []);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const y0 = P[a + 1], z0 = P[a + 2], y1 = P[b + 1], z1 = P[b + 2], y2 = P[c + 1], z2 = P[c + 2];
    const area = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0);
    // A triangle seen edge-on from the row's direction is never crossed.
    if (Math.abs(area) < 1e-12) continue;
    const jLo = Math.max(0, Math.ceil((Math.min(y0, y1, y2) - origin[1]) / cell));
    const jHi = Math.min(ny - 1, Math.floor((Math.max(y0, y1, y2) - origin[1]) / cell));
    const kLo = Math.max(0, Math.ceil((Math.min(z0, z1, z2) - origin[2]) / cell));
    const kHi = Math.min(nz - 1, Math.floor((Math.max(z0, z1, z2) - origin[2]) / cell));
    for (let k = kLo; k <= kHi; k++) for (let j = jLo; j <= jHi; j++) {
      // A row exactly through an edge or a corner would be counted twice or not at all: every row is taken a hair off.
      const y = origin[1] + j * cell + 1.3e-4, z = origin[2] + k * cell + 0.7e-4;
      const u = ((y - y0) * (z2 - z0) - (y2 - y0) * (z - z0)) / area;
      const v = ((y1 - y0) * (z - z0) - (y - y0) * (z1 - z0)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      crossings[j + ny * k].push(P[a] + u * (P[b] - P[a]) + v * (P[c] - P[a]));
    }
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    const xs = crossings[j + ny * k].sort((p, q) => p - q);
    for (let n = 0; n + 1 < xs.length; n += 2) {
      const from = Math.max(0, Math.ceil((xs[n] - origin[0]) / cell));
      const to = Math.min(nx - 1, Math.floor((xs[n + 1] - origin[0]) / cell));
      for (let i = from; i <= to; i++) inside[at(i, j, k)] = 1;
    }
  }

  // ── deep inside: carry the distance inwards, there and back, so every point inside knows the way out
  const far = BAND_MM - 1e-3;
  const step = (index: number, neighbour: number, length: number) => {
    if (inside[neighbour] && data[neighbour] + length < data[index]) data[index] = data[neighbour] + length;
  };
  for (let i = 0; i < data.length; i++) if (inside[i] && data[i] >= far) data[i] = 1e6;
  for (let pass = 0; pass < 2; pass++) {
    for (let n = 0; n < data.length; n++) {
      const index = pass ? data.length - 1 - n : n;
      if (!inside[index] || data[index] < far) continue;
      const i = index % nx, j = Math.floor(index / nx) % ny, k = Math.floor(index / (nx * ny));
      if (i > 0) step(index, index - 1, cell);
      if (i < nx - 1) step(index, index + 1, cell);
      if (j > 0) step(index, index - nx, cell);
      if (j < ny - 1) step(index, index + nx, cell);
      if (k > 0) step(index, index - nx * ny, cell);
      if (k < nz - 1) step(index, index + nx * ny, cell);
    }
  }
  for (let i = 0; i < data.length; i++) if (inside[i]) data[i] = -Math.min(data[i], 1e3);
  return { origin, cell, size, data };
}

/** The distance at a point (in the solid's own frame): read between the eight grid points round it; "far" outside the grid. */
export function distanceAt(field: DistanceField, x: number, y: number, z: number): number {
  const { origin, cell, size, data } = field;
  const fx = (x - origin[0]) / cell, fy = (y - origin[1]) / cell, fz = (z - origin[2]) / cell;
  if (fx < 0 || fy < 0 || fz < 0 || fx > size[0] - 1 || fy > size[1] - 1 || fz > size[2] - 1) return BAND_MM;
  const i = Math.min(size[0] - 2, Math.floor(fx)), j = Math.min(size[1] - 2, Math.floor(fy)), k = Math.min(size[2] - 2, Math.floor(fz));
  const tx = fx - i, ty = fy - j, tz = fz - k;
  const row = size[0], slab = size[0] * size[1];
  const o = i + row * j + slab * k;
  const x00 = data[o] + (data[o + 1] - data[o]) * tx;
  const x10 = data[o + row] + (data[o + row + 1] - data[o + row]) * tx;
  const x01 = data[o + slab] + (data[o + slab + 1] - data[o + slab]) * tx;
  const x11 = data[o + slab + row] + (data[o + slab + row + 1] - data[o + slab + row]) * tx;
  const y0 = x00 + (x10 - x00) * ty;
  const y1 = x01 + (x11 - x01) * ty;
  return y0 + (y1 - y0) * tz;
}

/** The way out at a point: the direction in which the distance grows fastest (not normalised; zero where the grid is flat). */
export function wayOut(field: DistanceField, x: number, y: number, z: number, out: Vec3): Vec3 {
  const h = field.cell * 0.5;
  out[0] = distanceAt(field, x + h, y, z) - distanceAt(field, x - h, y, z);
  out[1] = distanceAt(field, x, y + h, z) - distanceAt(field, x, y - h, z);
  out[2] = distanceAt(field, x, y, z + h) - distanceAt(field, x, y, z - h);
  return out;
}
