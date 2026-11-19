/**
 * Many round tubes as one mesh: what the wires of a robot are drawn with (brief 72). A
 * wire by itself is a few hundred triangles; what costs is a geometry and a draw for each,
 * built again whenever one moves. Here all of them share one set of buffers, which is
 * written again in place as long as nothing is added or taken away — and of which only the
 * stretches of the tubes that moved are written and sent to the graphics card. Each tube
 * also keeps the box it lies in: where the whole mesh lies is those boxes put together,
 * never a pass over every vertex, and a ray is tried on the triangles of the tubes whose
 * box it crosses only.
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
  /** The same for its vertices. */
  start: number[];
  /** For each tube the box it lies in — min x, y, z, max x, y, z; a tube without points has none (its min is above its max). */
  boxes: Float32Array;
}

/** A tube is this many-sided: round enough for a wire a few pixels thick. */
export const SIDES = 6;

/** A path gets a ring at each of its points and one between every two, where it is rounded: its corners turn in half steps. */
const ringsOf = (path: ArrayLike<number>): number => (path.length >= 6 ? (path.length / 3) * 2 - 1 : 0);

let centres = new Float32Array(0);

/** Round a ring: where each of its sides points, as shares of the two directions across the path. Worked out once — a robot's wires are half a million of these. */
const ROUND = Array.from({ length: SIDES }, (_, s) => [Math.cos((2 * Math.PI * s) / SIDES), Math.sin((2 * Math.PI * s) / SIDES)]);

/**
 * Builds the tubes. `into` is what was built last time: if the tubes still have the same
 * numbers of points it is filled again and returned itself — nothing is allocated — and
 * otherwise a new mesh is made. `kept` says, tube by tube, that it is as it was built into
 * `into`: when the mesh is filled again those are left alone, so a robot that moves one leg
 * writes the wires of that leg (`writtenSpans` says where in the buffers they are).
 */
export function buildTubes(tubes: Tube[], into?: TubeMesh, kept?: ArrayLike<boolean>): TubeMesh {
  let rings = 0;
  let triangles = 0;
  const first: number[] = [];
  const start: number[] = [];
  for (const tube of tubes) {
    const own = ringsOf(tube.path);
    first.push(triangles);
    start.push(rings * SIDES);
    rings += own;
    triangles += Math.max(0, own - 1) * SIDES * 2;
  }
  first.push(triangles);
  start.push(rings * SIDES);
  const same = into && into.positions.length === rings * SIDES * 3 && into.index.length === triangles * 3 && into.first.length === first.length && into.first.every((n, i) => n === first[i]);
  const mesh: TubeMesh = same
    ? into
    : { positions: new Float32Array(rings * SIDES * 3), normals: new Float32Array(rings * SIDES * 3), colors: new Float32Array(rings * SIDES * 3), index: new Uint32Array(triangles * 3), first, start, boxes: new Float32Array(tubes.length * 6) };
  const { positions, normals, colors, index, boxes } = mesh;

  let ring = 0;
  let face = 0;
  for (let n = 0; n < tubes.length; n++) {
    const { path, radius, color } = tubes[n];
    const own = ringsOf(path);
    if (same && kept?.[n]) {
      ring += own;
      continue;
    }
    // The box of the tube: its middle line, and its radius further on every side.
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    if (!own) {
      boxes.set(low, n * 6);
      boxes.set(high, n * 6 + 3);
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
        const at = centres[k * 3 + a];
        if (at < low[a]) low[a] = at;
        if (at > high[a]) high[a] = at;
      }
    }
    for (let a = 0; a < 3; a++) {
      boxes[n * 6 + a] = low[a] - radius;
      boxes[n * 6 + 3 + a] = high[a] + radius;
    }
    // A frame carried along the path without twisting: the side of each ring is the side of the one before, turned with the path.
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < own; k++) {
      const p = Math.max(0, k - 1) * 3, q = Math.min(own - 1, k + 1) * 3;
      let tx = centres[q] - centres[p], ty = centres[q + 1] - centres[p + 1], tz = centres[q + 2] - centres[p + 2];
      const t = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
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
      const across = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= across;
      ny /= across;
      nz /= across;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      for (let s = 0; s < SIDES; s++) {
        const c = ROUND[s][0], d = ROUND[s][1];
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

/**
 * The stretches of the vertex buffers that hold the tubes not `kept` — what a build that filled the mesh again
 * wrote — each as [where it starts in the flat arrays, how many numbers]; neighbours are one stretch.
 */
export function writtenSpans(mesh: TubeMesh, kept: ArrayLike<boolean>): [number, number][] {
  const spans: [number, number][] = [];
  for (let n = 0; n + 1 < mesh.start.length; n++) {
    const from = mesh.start[n] * 3, count = (mesh.start[n + 1] - mesh.start[n]) * 3;
    if (kept[n] || !count) continue;
    const last = spans[spans.length - 1];
    if (last && last[0] + last[1] === from) last[1] += count;
    else spans.push([from, count]);
  }
  return spans;
}

/** The box all the tubes lie in — min x, y, z, max x, y, z — put together from the box of each; null when there is no tube. */
export function tubesBox(mesh: TubeMesh): number[] | null {
  const { boxes } = mesh;
  const all = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < boxes.length; i += 6) {
    for (let a = 0; a < 3; a++) {
      if (boxes[i + a] < all[a]) all[a] = boxes[i + a];
      if (boxes[i + 3 + a] > all[3 + a]) all[3 + a] = boxes[i + 3 + a];
    }
  }
  return all[0] <= all[3] ? all : null;
}

/** Where a ray meets a tube: which tube, which triangle of the mesh, and how far along the ray. */
export interface TubeHit {
  tube: number;
  triangle: number;
  distance: number;
}

/**
 * The tubes a ray meets, each where the ray enters it, nearest first. `origin` and
 * `direction` (of length one) are in the frame the tubes were built in. A tube is looked at
 * only when the ray crosses its box, and then stretch by stretch: the triangles between two
 * rings are tried only where the ray comes as near to that stretch as the tube is thick. So
 * a click among hundreds of long wires costs the few stretches it passes, not every triangle.
 */
export function rayHits(mesh: TubeMesh, origin: ArrayLike<number>, direction: ArrayLike<number>): TubeHit[] {
  const { positions, index, first, start, boxes } = mesh;
  const ox = origin[0], oy = origin[1], oz = origin[2];
  const dx = direction[0], dy = direction[1], dz = direction[2];
  // A ring's middle is half-way between two of its vertices that face each other.
  const across = (SIDES >> 1) * 3;
  const hits: TubeHit[] = [];
  for (let n = 0; n + 1 < first.length; n++) {
    // Through the box at all? Along every axis the ray is inside the box for a stretch: the three stretches must overlap.
    let near = 0, far = Infinity;
    for (let a = 0; a < 3 && near <= far; a++) {
      const o = origin[a], d = direction[a], low = boxes[n * 6 + a], high = boxes[n * 6 + 3 + a];
      if (Math.abs(d) < 1e-12) {
        if (!(o >= low && o <= high)) far = -1;
        continue;
      }
      const t1 = (low - o) / d, t2 = (high - o) / d;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    if (!(near <= far)) continue;
    const rings = (start[n + 1] - start[n]) / SIDES;
    let best = Infinity, at = -1;
    // The middle of the ring before, and half the tube's thickness (measured on the first ring).
    let v = start[n] * 3;
    let ax = (positions[v] + positions[v + across]) / 2, ay = (positions[v + 1] + positions[v + across + 1]) / 2, az = (positions[v + 2] + positions[v + across + 2]) / 2;
    const radius = Math.sqrt((positions[v] - ax) ** 2 + (positions[v + 1] - ay) ** 2 + (positions[v + 2] - az) ** 2);
    for (let k = 0; k + 1 < rings; k++) {
      v += SIDES * 3;
      const bx = (positions[v] + positions[v + across]) / 2, by = (positions[v + 1] + positions[v + across + 1]) / 2, bz = (positions[v + 2] + positions[v + across + 2]) / 2;
      // A ball round the stretch from this ring to the next: does the ray come inside it?
      const mx = (ax + bx) / 2 - ox, my = (ay + by) / 2 - oy, mz = (az + bz) / 2 - oz;
      const reach = radius + Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2) / 2;
      const along = mx * dx + my * dy + mz * dz;
      ax = bx;
      ay = by;
      az = bz;
      if (along < -reach || mx * mx + my * my + mz * mz - along * along > reach * reach) continue;
      const from = first[n] + k * SIDES * 2;
      for (let t = from; t < from + SIDES * 2; t++) {
        const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
        // Möller–Trumbore, from either side of the triangle.
        const e1x = positions[b] - positions[a], e1y = positions[b + 1] - positions[a + 1], e1z = positions[b + 2] - positions[a + 2];
        const e2x = positions[c] - positions[a], e2y = positions[c + 1] - positions[a + 1], e2z = positions[c + 2] - positions[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const sx = ox - positions[a], sy = oy - positions[a + 1], sz = oz - positions[a + 2];
        const u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const w = (dx * qx + dy * qy + dz * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const distance = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (distance >= 0 && distance < best) {
          best = distance;
          at = t;
        }
      }
    }
    if (at >= 0) hits.push({ tube: n, triangle: at, distance: best });
  }
  return hits.sort((x, y) => x.distance - y.distance);
}
