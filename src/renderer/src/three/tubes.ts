/**
 * Many round tubes as one mesh: what the wires of a robot are drawn with (brief 72). A
 * wire by itself is a few hundred triangles; what costs is a geometry and a draw for each,
 * built again whenever one moves. Here all of them share one set of buffers, which is
 * written again in place as long as nothing is added or taken away — and of which only the
 * stretches of the tubes that moved are written and sent to the graphics card. Each tube
 * also keeps the box it lies in: where the whole mesh lies is those boxes put together,
 * never a pass over every vertex, and a ray is tried on the triangles of the tubes whose
 * box it crosses only.
 *
 * A tube looks like a wire (brief 207): it follows a smooth curve through the points of its
 * path, its rings stand close where that curve bends and far apart where it runs straight —
 * the same number of rings for a path of so many points, wherever they stand, so a wire that
 * moves is still written into the buffers it has — and both its ends are closed and round.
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
  /** How thick each tube is: its radius. */
  radii: Float32Array;
}

/** A tube is this many-sided: round to the eye also where a wire fills a good part of the view. */
export const SIDES = 8;
/** Each end of a tube is closed by this many rings: one that draws it in, and its tip. */
export const CAP = 2;
/** The dome of an end: how far out each of its rings stands (in radii), and how wide it is there. */
const DOME = [
  [0.72, 0.62],
  [1, 0],
];
/** A stretch of the path gets rings by how much the path turns there: one that turns a radian counts as this many straight ones. */
const BEND_RINGS = 7;

/** The rings along the body of a tube: three for every two points of its path. They stand where the path bends, so that is enough. */
export const bodyRings = (points: number): number => Math.max(2, Math.ceil(points * 1.5));
/** All the rings of a tube: its body, and the two ends. */
const ringsOf = (path: ArrayLike<number>): number => (path.length >= 6 ? bodyRings(path.length / 3) + 2 * CAP : 0);

let centres = new Float32Array(0);
/** For each ring: how wide it is (in radii), and how far its side leans outward along the tube (0: straight out from the middle; ±1: along the tube). */
let wide = new Float32Array(0);
let lean = new Float32Array(0);
/** For each stretch between two points of the path: how many straight stretches it counts as. */
let weight = new Float32Array(0);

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
    : { positions: new Float32Array(rings * SIDES * 3), normals: new Float32Array(rings * SIDES * 3), colors: new Float32Array(rings * SIDES * 3), index: new Uint32Array(triangles * 3), first, start, boxes: new Float32Array(tubes.length * 6), radii: new Float32Array(tubes.length) };
  const { positions, normals, colors, index, boxes, radii } = mesh;

  let ring = 0;
  let face = 0;
  for (let n = 0; n < tubes.length; n++) {
    const { path, radius, color } = tubes[n];
    const own = ringsOf(path);
    if (same && kept?.[n]) {
      ring += own;
      continue;
    }
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    if (!own) {
      boxes.set(low, n * 6);
      boxes.set(high, n * 6 + 3);
      continue;
    }
    const points = path.length / 3;
    const body = own - 2 * CAP;
    radii[n] = radius;
    if (centres.length < own * 3) {
      centres = new Float32Array(own * 3);
      wide = new Float32Array(own);
      lean = new Float32Array(own);
    }
    if (weight.length < points) weight = new Float32Array(points);
    // How much each stretch counts for: by how far the path turns at its two ends.
    let turnBefore = 0;
    let total = 0;
    for (let i = 0; i + 1 < points; i++) {
      let turnAfter = 0;
      if (i + 2 < points) {
        const ux = path[i * 3 + 3] - path[i * 3], uy = path[i * 3 + 4] - path[i * 3 + 1], uz = path[i * 3 + 5] - path[i * 3 + 2];
        const vx = path[i * 3 + 6] - path[i * 3 + 3], vy = path[i * 3 + 7] - path[i * 3 + 4], vz = path[i * 3 + 8] - path[i * 3 + 5];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        turnAfter = Math.atan2(Math.sqrt(cx * cx + cy * cy + cz * cz), ux * vx + uy * vy + uz * vz);
      }
      total += weight[i] = 1 + (BEND_RINGS * (turnBefore + turnAfter)) / 2;
      turnBefore = turnAfter;
    }
    // The middle of each ring of the body: on the smooth curve through the points (Catmull-Rom), evenly by what the stretches count for.
    let i = 0;
    let passed = 0;
    for (let k = 0; k < body; k++) {
      const want = (total * k) / (body - 1);
      while (i + 2 < points && passed + weight[i] < want) passed += weight[i++];
      const u = Math.min(1, Math.max(0, (want - passed) / weight[i]));
      const u2 = u * u, u3 = u2 * u;
      const at = (CAP + k) * 3;
      for (let a = 0; a < 3; a++) {
        const p1 = path[i * 3 + a], p2 = path[i * 3 + 3 + a];
        // Past either end the path is taken to go straight on.
        const p0 = i > 0 ? path[i * 3 - 3 + a] : 2 * p1 - p2;
        const p3 = i + 2 < points ? path[i * 3 + 6 + a] : 2 * p2 - p1;
        centres[at + a] = 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
      }
      wide[CAP + k] = 1;
      lean[CAP + k] = 0;
    }
    // Its two ends: closed by a small dome, out along the way the tube ends.
    for (const end of [0, 1]) {
      const edge = end ? CAP + body - 1 : CAP, inner = end ? edge - 1 : edge + 1;
      let ox = centres[edge * 3] - centres[inner * 3], oy = centres[edge * 3 + 1] - centres[inner * 3 + 1], oz = centres[edge * 3 + 2] - centres[inner * 3 + 2];
      const o = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
      ox /= o;
      oy /= o;
      oz /= o;
      for (let c = 0; c < CAP; c++) {
        const cap = end ? edge + 1 + c : edge - 1 - c;
        const out = DOME[c][0] * radius;
        centres[cap * 3] = centres[edge * 3] + ox * out;
        centres[cap * 3 + 1] = centres[edge * 3 + 1] + oy * out;
        centres[cap * 3 + 2] = centres[edge * 3 + 2] + oz * out;
        wide[cap] = DOME[c][1];
        // Along the tube the rings run from its start to its end: at its start "outward" is against that.
        lean[cap] = (end ? 1 : -1) * Math.sqrt(1 - DOME[c][1] * DOME[c][1]);
      }
    }
    // The box: round the middles of the body's rings — an end's dome lies within a radius of the last of them.
    for (let k = CAP; k < CAP + body; k++) {
      for (let a = 0; a < 3; a++) {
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
      const reach = radius * wide[k], out = lean[k], side = Math.sqrt(1 - out * out);
      for (let s = 0; s < SIDES; s++) {
        const c = ROUND[s][0], d = ROUND[s][1];
        const v = ((ring + k) * SIDES + s) * 3;
        const ox = c * nx + d * bx, oy = c * ny + d * by, oz = c * nz + d * bz;
        // The side of a ring faces straight out from the middle; on the dome of an end it leans the way the tube ends.
        normals[v] = ox * side + tx * out;
        normals[v + 1] = oy * side + ty * out;
        normals[v + 2] = oz * side + tz * out;
        positions[v] = centres[k * 3] + ox * reach;
        positions[v + 1] = centres[k * 3 + 1] + oy * reach;
        positions[v + 2] = centres[k * 3 + 2] + oz * reach;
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
  const { positions, index, first, start, boxes, radii } = mesh;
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
    // The middle of the ring before, and half the tube's thickness.
    let v = start[n] * 3;
    let ax = (positions[v] + positions[v + across]) / 2, ay = (positions[v + 1] + positions[v + across + 1]) / 2, az = (positions[v + 2] + positions[v + across + 2]) / 2;
    const radius = radii[n];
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
