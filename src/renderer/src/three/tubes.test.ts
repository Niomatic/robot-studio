import { describe, expect, it } from 'vitest';
import { SIDES, buildTubes, rayHits, tubeOf, tubesBox, writtenSpans, type Tube } from './tubes';

const straight: Tube = { path: [0, 0, 0, 10, 0, 0, 20, 0, 0], radius: 2, color: [1, 0.5, 0] };
/** Along x, round a corner, up z. */
const bent: Tube = { path: [0, 0, 0, 8, 0, 0, 14, 0, 2, 16, 0, 8, 16, 0, 16], radius: 1.5, color: [0, 0, 1] };

const vertex = (values: Float32Array, i: number) => [values[i * 3], values[i * 3 + 1], values[i * 3 + 2]];

describe('wires as one mesh of tubes', () => {
  it('gives a path a ring at each point and one between, and joins them with two triangles a side', () => {
    const mesh = buildTubes([straight]);
    // 3 points → 5 rings → 4 stretches.
    expect(mesh.positions.length).toBe(5 * SIDES * 3);
    expect(mesh.index.length).toBe(4 * SIDES * 2 * 3);
    expect(mesh.first).toEqual([0, 4 * SIDES * 2]);
    for (let i = 0; i < 5 * SIDES; i++) {
      const [x, y, z] = vertex(mesh.positions, i);
      const [nx, ny, nz] = vertex(mesh.normals, i);
      // On a straight path every vertex is the radius away from the axis, its normal pointing straight out.
      expect(Math.hypot(y, z)).toBeCloseTo(2, 5);
      expect([nx, Math.hypot(ny, nz)]).toEqual([expect.closeTo(0, 5), expect.closeTo(1, 5)]);
      expect(y * ny + z * nz).toBeCloseTo(2, 5);
      expect(x).toBeCloseTo(Math.floor(i / SIDES) * 5, 5);
      expect(vertex(mesh.colors, i)).toEqual([1, 0.5, 0]);
    }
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
      expect(normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2], `triangle ${t / 3}`).toBeGreaterThan(0);
    }
    // The same side of every ring stays on the same side of the wire: neighbours never turn by more than the bend itself.
    for (let ring = 0; ring + 1 < rings; ring++) {
      const [a, b] = [vertex(mesh.normals, ring * SIDES), vertex(mesh.normals, (ring + 1) * SIDES)];
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(0.7);
    }
  });

  it('keeps several tubes in one mesh and says whose a triangle is', () => {
    const mesh = buildTubes([straight, bent]);
    expect(mesh.first).toEqual([0, 4 * SIDES * 2, 4 * SIDES * 2 + 8 * SIDES * 2]);
    expect(tubeOf(mesh, 0)).toBe(0);
    expect(tubeOf(mesh, 4 * SIDES * 2)).toBe(1);
    expect(tubeOf(mesh, mesh.index.length / 3)).toBe(-1);
    // The second tube's triangles use its own vertices.
    expect(Math.min(...mesh.index.slice(mesh.first[1] * 3))).toBe(5 * SIDES);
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
    // The second tube's first vertex: the first tube has five rings.
    const second = 5 * SIDES;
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
    const [a, b] = [5 * SIDES * 3, 9 * SIDES * 3];
    expect(mesh.start).toEqual([0, 5 * SIDES, 14 * SIDES, 19 * SIDES, 24 * SIDES]);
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
    // It enters the upper tube at its top (a six-sided tube of radius 2 is between 1.73 and 2 thick there).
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
