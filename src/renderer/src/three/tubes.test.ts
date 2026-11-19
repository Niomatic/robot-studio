import { describe, expect, it } from 'vitest';
import { CAP, SIDES, bodyRings, buildTubes, rayHits, tubeOf, tubesBox, writtenSpans, type Tube } from './tubes';

const straight: Tube = { path: [0, 0, 0, 10, 0, 0, 20, 0, 0], radius: 2, color: [1, 0.5, 0] };
/** Along x, round a corner, up z. */
const bent: Tube = { path: [0, 0, 0, 8, 0, 0, 14, 0, 2, 16, 0, 8, 16, 0, 16], radius: 1.5, color: [0, 0, 1] };

const vertex = (values: Float32Array, i: number) => [values[i * 3], values[i * 3 + 1], values[i * 3 + 2]];
/** All the rings of a tube along a path of so many points: its body, and the two that close each end. */
const ringsOf = (points: number) => bodyRings(points) + 2 * CAP;
const R3 = ringsOf(3), R5 = ringsOf(5);

describe('wires as one mesh of tubes', () => {
  it('gives a path three rings for every two of its points, closes both ends, and joins the rings with two triangles a side', () => {
    const mesh = buildTubes([straight]);
    // 3 points → 5 rings along the body and 2 at either end → 8 stretches.
    expect(R3).toBe(9);
    expect(mesh.positions.length).toBe(R3 * SIDES * 3);
    expect(mesh.index.length).toBe((R3 - 1) * SIDES * 2 * 3);
    expect(mesh.first).toEqual([0, (R3 - 1) * SIDES * 2]);
    expect(Array.from(mesh.radii)).toEqual([2]);
    for (let i = CAP * SIDES; i < (R3 - CAP) * SIDES; i++) {
      const [x, y, z] = vertex(mesh.positions, i);
      const [nx, ny, nz] = vertex(mesh.normals, i);
      // On a straight path every vertex of the body is the radius away from the axis, its normal pointing straight out; the rings stand evenly.
      expect(Math.hypot(y, z)).toBeCloseTo(2, 5);
      expect([nx, Math.hypot(ny, nz)]).toEqual([expect.closeTo(0, 5), expect.closeTo(1, 5)]);
      expect(y * ny + z * nz).toBeCloseTo(2, 5);
      expect(x).toBeCloseTo((Math.floor(i / SIDES) - CAP) * 5, 5);
      expect(vertex(mesh.colors, i)).toEqual([1, 0.5, 0]);
    }
    // Each end is closed and round: drawn in a little beyond the last ring of the body, then a tip a radius out, facing the way the tube ends.
    const [tipX, , tipZ] = vertex(mesh.positions, 0);
    expect([tipX, tipZ]).toEqual([expect.closeTo(-2, 5), expect.closeTo(0, 5)]);
    expect(vertex(mesh.normals, 0)[0]).toBeCloseTo(-1, 5);
    const [domeX, domeY, domeZ] = vertex(mesh.positions, SIDES);
    expect(domeX).toBeLessThan(0);
    expect(domeX).toBeGreaterThan(-2);
    expect(Math.hypot(domeY, domeZ)).toBeLessThan(2);
    expect(vertex(mesh.positions, (R3 - 1) * SIDES)[0]).toBeCloseTo(22, 5);
    expect(vertex(mesh.normals, (R3 - 1) * SIDES)[0]).toBeCloseTo(1, 5);
  });

  it('puts its rings where the path bends', () => {
    // Forty millimetres straight, then a quarter turn within a few: most of the rings stand in the turn.
    const path = [0, 0, 0, 10, 0, 0, 20, 0, 0, 30, 0, 0, 40, 0, 0, 43, 0, 1, 45, 0, 3, 46, 0, 6];
    const mesh = buildTubes([{ path, radius: 1, color: [0, 0, 0] }]);
    const rings = mesh.positions.length / 3 / SIDES;
    const middle = (ring: number) => (mesh.positions[ring * SIDES * 3] + mesh.positions[(ring * SIDES + SIDES / 2) * 3]) / 2;
    let straightPart = 0, turn = 0;
    for (let ring = CAP; ring < rings - CAP; ring++) {
      if (middle(ring) < 39) straightPart++;
      else turn++;
    }
    expect(turn).toBeGreaterThan(straightPart);
    // And the rings of the body still run from the first point of the path to its last.
    expect(middle(CAP)).toBeCloseTo(0, 5);
    expect(middle(rings - CAP - 1)).toBeCloseTo(46, 5);
  });

  it('faces outwards all the way round a bend, without twisting', () => {
    const mesh = buildTubes([bent]);
    const { positions, index } = mesh;
    const rings = positions.length / 3 / SIDES;
    const centre = (ring: number) => [0, 1, 2].map((a) => Array.from({ length: SIDES }, (_, s) => positions[(ring * SIDES + s) * 3 + a]).reduce((x, y) => x + y, 0) / SIDES);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]].map((i) => vertex(positions, i));
      const normal = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const ring = Math.floor(index[t] / SIDES);
      const mid = centre(ring).map((n, k) => (n + centre(Math.min(rings - 1, ring + 1))[k]) / 2);
      const out = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - mid[k]);
      // (At a tip the ring is a point: of the two triangles a side there, one has no area.)
      if (Math.hypot(...normal) < 1e-9) continue;
      expect(normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2], `triangle ${t / 3}`).toBeGreaterThan(0);
    }
    // The same side of every ring stays on the same side of the wire: along the body neighbours never turn by more than the bend itself.
    for (let ring = CAP; ring + 1 < rings - CAP; ring++) {
      const [a, b] = [vertex(mesh.normals, ring * SIDES), vertex(mesh.normals, (ring + 1) * SIDES)];
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(0.7);
    }
  });

  it('keeps several tubes in one mesh and says whose a triangle is', () => {
    const mesh = buildTubes([straight, bent]);
    expect(mesh.first).toEqual([0, (R3 - 1) * SIDES * 2, (R3 - 1) * SIDES * 2 + (R5 - 1) * SIDES * 2]);
    expect(tubeOf(mesh, 0)).toBe(0);
    expect(tubeOf(mesh, (R3 - 1) * SIDES * 2)).toBe(1);
    expect(tubeOf(mesh, mesh.index.length / 3)).toBe(-1);
    // The second tube's triangles use its own vertices.
    expect(Math.min(...mesh.index.slice(mesh.first[1] * 3))).toBe(R3 * SIDES);
  });

  it('is written again in place when the tubes only moved, and made anew when one changed its length', () => {
    const mesh = buildTubes([straight, bent]);
    const moved = buildTubes([{ ...straight, path: [0, 5, 0, 10, 5, 0, 20, 5, 0] }, bent], mesh);
    expect(moved).toBe(mesh);
    expect(vertex(mesh.positions, 0)[1]).toBeGreaterThan(2.9);
    expect(buildTubes([{ ...straight, path: [0, 0, 0, 10, 0, 0] }, bent], mesh)).not.toBe(mesh);
  });

  it('leaves a tube alone that is said to be as it was built, and writes the others', () => {
    const mesh = buildTubes([straight, bent]);
    // The second tube's first vertex: after all the rings of the first.
    const second = R3 * SIDES;
    const before = [vertex(mesh.positions, 0), vertex(mesh.positions, second)];
    // The first tube is given a moved path but called kept: it must not be written. The second moves and is written.
    const moved = buildTubes([{ ...straight, path: [0, 5, 0, 10, 5, 0, 20, 5, 0] }, { ...bent, path: Array.from(bent.path, (n, i) => (i % 3 === 1 ? n + 7 : n)) }], mesh, [true, false]);
    expect(moved).toBe(mesh);
    expect(vertex(mesh.positions, 0)).toEqual(before[0]);
    expect(vertex(mesh.positions, second)[1]).toBeCloseTo(before[1][1] + 7, 5);
    // A mesh that has to be made anew writes every tube, whatever is said.
    const anew = buildTubes([{ ...straight, path: [0, 5, 0, 10, 5, 0] }, bent], mesh, [true, true]);
    expect(anew).not.toBe(mesh);
    expect(vertex(anew.positions, 0)[1]).toBeGreaterThan(2.9);
  });

  it('keeps the box each tube lies in, and puts them together without looking at a vertex', () => {
    const none: Tube = { path: [1, 2, 3], radius: 1, color: [0, 0, 0] };
    const mesh = buildTubes([straight, none, bent]);
    expect(Array.from(mesh.boxes.slice(0, 6))).toEqual([-2, -2, -2, 22, 2, 2]);
    // Every vertex of a tube is inside its box.
    [0, 2].forEach((n) => {
      for (let v = mesh.start[n]; v < mesh.start[n + 1]; v++) {
        vertex(mesh.positions, v).forEach((value, a) => {
          expect(value).toBeGreaterThanOrEqual(mesh.boxes[n * 6 + a] - 1e-4);
          expect(value).toBeLessThanOrEqual(mesh.boxes[n * 6 + 3 + a] + 1e-4);
        });
      }
    });
    // A tube without a line has no box, and takes no part in the whole.
    expect(mesh.boxes[6]).toBeGreaterThan(mesh.boxes[9]);
    const all = tubesBox(mesh)!;
    expect(all.slice(0, 3)).toEqual([-2, -2, -2]);
    expect(all[3]).toBe(22);
    expect(all[5]).toBeCloseTo(17.5, 5);
    expect(tubesBox(buildTubes([none]))).toBeNull();
    // A tube that moves takes its box along; one that is kept keeps its own.
    buildTubes([straight, none, { ...bent, path: Array.from(bent.path, (n, i) => (i % 3 === 1 ? n + 7 : n)) }], mesh, [true, true, false]);
    expect(tubesBox(mesh)![4]).toBeCloseTo(8.5, 5);
    expect(Array.from(mesh.boxes.slice(0, 6))).toEqual([-2, -2, -2, 22, 2, 2]);
  });

  it('says which stretches of the buffers the tubes that were written take, neighbours as one', () => {
    const mesh = buildTubes([straight, bent, straight, straight]);
    const [a, b] = [R3 * SIDES * 3, R5 * SIDES * 3];
    expect(mesh.start).toEqual([0, R3 * SIDES, (R3 + R5) * SIDES, (2 * R3 + R5) * SIDES, (3 * R3 + R5) * SIDES]);
    expect(writtenSpans(mesh, [true, true, true, true])).toEqual([]);
    expect(writtenSpans(mesh, [true, false, true, true])).toEqual([[a, b]]);
    expect(writtenSpans(mesh, [false, true, false, false])).toEqual([[0, a], [a + b, 2 * a]]);
    expect(writtenSpans(mesh, [false, false, false, false])).toEqual([[0, mesh.positions.length]]);
  });

  it('finds the tubes a ray meets by their boxes, nearest first, each where the ray enters it', () => {
    // Two tubes along x, one 30 above the other, and one off to the side.
    const low: Tube = { path: [0, 0, 0, 10, 0, 0, 20, 0, 0], radius: 2, color: [0, 0, 0] };
    const high: Tube = { path: [0, 0, 30, 10, 0, 30, 20, 0, 30], radius: 2, color: [0, 0, 0] };
    const aside: Tube = { path: [0, 50, 0, 10, 50, 0, 20, 50, 0], radius: 2, color: [0, 0, 0] };
    const mesh = buildTubes([low, aside, high]);
    // Straight down through the middle of both.
    const down = rayHits(mesh, [7, 0, 100], [0, 0, -1]);
    expect(down.map((hit) => hit.tube)).toEqual([2, 0]);
    // It enters the upper tube at its top (an eight-sided tube of radius 2 is between 1.85 and 2 thick there).
    expect(down[0].distance).toBeGreaterThanOrEqual(68 - 1e-6);
    expect(down[0].distance).toBeLessThanOrEqual(68.3);
    expect(down[1].distance - down[0].distance).toBeCloseTo(30, 5);
    down.forEach((hit) => expect(tubeOf(mesh, hit.triangle)).toBe(hit.tube));
    expect(rayHits(mesh, [7, 50, 100], [0, 0, -1]).map((hit) => hit.tube)).toEqual([1]);
    // Past all of them, and looking away from them: nothing.
    expect(rayHits(mesh, [7, 20, 100], [0, 0, -1])).toEqual([]);
    expect(rayHits(mesh, [7, 0, 100], [0, 0, 1])).toEqual([]);
    // Through a tube's box but beside the tube in it (a bent tube leaves most of its box empty): nothing either.
    expect(rayHits(buildTubes([bent]), [15, 0, 100], [0, 0, -1]).length).toBe(1);
    expect(rayHits(buildTubes([bent]), [2, 0, 100], [0, 0, -1]).length).toBe(1);
    expect(rayHits(buildTubes([bent]), [2, -10, 12], [0, 1, 0])).toEqual([]);
  });
});
