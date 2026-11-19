/**
 * Many round tubes as one mesh: what the wires of a robot are drawn with (brief 72). A
 * wire by itself is a few hundred triangles; what costs is a geometry and a draw for each,
 * built again whenever one moves. Here all of them share one set of buffers, which is
 * written again in place as long as nothing is added or taken away.
 */

/** A tube to build: the line it follows (flat xyz), how thick it is, its colour (linear rgb). */
export interface Tube {
  path: ArrayLike<number>;
  radius: number;
  color: ArrayLike<number>;
}

export interface TubeMesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  index: Uint32Array;
  /** For each tube the number of its first triangle, and at the end the number of all of them. */
  first: number[];
}

/** A tube is this many-sided: round enough for a wire a few pixels thick. */
export const SIDES = 6;

/** A path gets a ring at each of its points and one between every two, where it is rounded: its corners turn in half steps. */
const ringsOf = (path: ArrayLike<number>): number => (path.length >= 6 ? (path.length / 3) * 2 - 1 : 0);

let centres = new Float32Array(0);

/**
 * Builds the tubes. `into` is what was built last time: if the tubes still have the same
 * numbers of points it is filled again and returned itself — nothing is allocated — and
 * otherwise a new mesh is made. `kept` says, tube by tube, that it is as it was built into
 * `into`: when the mesh is filled again those are left alone, so a robot that moves one leg
 * writes the wires of that leg.
 */
export function buildTubes(tubes: Tube[], into?: TubeMesh, kept?: ArrayLike<boolean>): TubeMesh {
  let rings = 0;
  let triangles = 0;
  const first: number[] = [];
  for (const tube of tubes) {
    const own = ringsOf(tube.path);
    first.push(triangles);
    rings += own;
    triangles += Math.max(0, own - 1) * SIDES * 2;
  }
  first.push(triangles);
  const same = into && into.positions.length === rings * SIDES * 3 && into.index.length === triangles * 3 && into.first.length === first.length && into.first.every((n, i) => n === first[i]);
  const mesh: TubeMesh = same ? into : { positions: new Float32Array(rings * SIDES * 3), normals: new Float32Array(rings * SIDES * 3), colors: new Float32Array(rings * SIDES * 3), index: new Uint32Array(triangles * 3), first };
  const { positions, normals, colors, index } = mesh;

  let ring = 0;
  let face = 0;
  for (let n = 0; n < tubes.length; n++) {
    const { path, radius, color } = tubes[n];
    const own = ringsOf(path);
    if (!own) continue;
    if (same && kept?.[n]) {
      ring += own;
      continue;
    }
    const points = path.length / 3;
    if (centres.length < own * 3) centres = new Float32Array(own * 3);
    // The middle of each ring: the points themselves, and between two of them the point a smooth curve through four passes (Catmull-Rom).
    for (let k = 0; k < own; k++) {
      const i = k >> 1;
      for (let a = 0; a < 3; a++) {
        if (k % 2 === 0) centres[k * 3 + a] = path[i * 3 + a];
        else {
          // Past either end the path is taken to go straight on.
          const before = i > 0 ? path[(i - 1) * 3 + a] : 2 * path[i * 3 + a] - path[(i + 1) * 3 + a];
          const after = i + 2 < points ? path[(i + 2) * 3 + a] : 2 * path[(i + 1) * 3 + a] - path[i * 3 + a];
          centres[k * 3 + a] = (-before + 9 * path[i * 3 + a] + 9 * path[(i + 1) * 3 + a] - after) / 16;
        }
      }
    }
    // A frame carried along the path without twisting: the side of each ring is the side of the one before, turned with the path.
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < own; k++) {
      const p = Math.max(0, k - 1) * 3, q = Math.min(own - 1, k + 1) * 3;
      let tx = centres[q] - centres[p], ty = centres[q + 1] - centres[p + 1], tz = centres[q + 2] - centres[p + 2];
      const t = Math.hypot(tx, ty, tz) || 1;
      tx /= t;
      ty /= t;
      tz /= t;
      if (k === 0) {
        // Any side to start from: away from the axis the path is least along.
        const ax = Math.abs(tx), ay = Math.abs(ty), az = Math.abs(tz);
        nx = ax <= ay && ax <= az ? 1 : 0;
        ny = nx ? 0 : ay <= az ? 1 : 0;
        nz = nx || ny ? 0 : 1;
      }
      const along = nx * tx + ny * ty + nz * tz;
      nx -= tx * along;
      ny -= ty * along;
      nz -= tz * along;
      const n = Math.hypot(nx, ny, nz) || 1;
      nx /= n;
      ny /= n;
      nz /= n;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      for (let s = 0; s < SIDES; s++) {
        const angle = (2 * Math.PI * s) / SIDES, c = Math.cos(angle), d = Math.sin(angle);
        const v = ((ring + k) * SIDES + s) * 3;
        const ox = c * nx + d * bx, oy = c * ny + d * by, oz = c * nz + d * bz;
        normals[v] = ox;
        normals[v + 1] = oy;
        normals[v + 2] = oz;
        positions[v] = centres[k * 3] + ox * radius;
        positions[v + 1] = centres[k * 3 + 1] + oy * radius;
        positions[v + 2] = centres[k * 3 + 2] + oz * radius;
        colors[v] = color[0];
        colors[v + 1] = color[1];
        colors[v + 2] = color[2];
      }
    }
    if (!same) {
      for (let k = 0; k + 1 < own; k++) {
        for (let s = 0; s < SIDES; s++) {
          const a = (ring + k) * SIDES + s, b = (ring + k) * SIDES + ((s + 1) % SIDES);
          index[face++] = a;
          index[face++] = b;
          index[face++] = a + SIDES;
          index[face++] = b;
          index[face++] = b + SIDES;
          index[face++] = a + SIDES;
        }
      }
    }
    ring += own;
  }
  return mesh;
}

/** The tube a triangle belongs to (by the number of the triangle), or -1. */
export function tubeOf(mesh: TubeMesh, triangle: number): number {
  for (let i = 0; i + 1 < mesh.first.length; i++) if (triangle >= mesh.first[i] && triangle < mesh.first[i + 1]) return i;
  return -1;
}
