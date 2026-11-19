import { describe, expect, it } from 'vitest';
import { buildChain, layChain, wallsOf, type Barrier, type Chain } from './wirePhysics';
import { distanceAt, distanceField } from './distanceField';
import type { Vec3 } from './types';

/** A closed box as a triangle mesh, centred on the origin of its own frame. */
function boxMesh(size: Vec3) {
  const [x, y, z] = size.map((n) => n / 2);
  const corners = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
  return { positions: new Float32Array(corners.flat()), indices: new Uint32Array(faces.flat()) };
}
const block = (partId: string, size: Vec3, position: Vec3): Barrier => ({ partId, field: distanceField(boxMesh(size)), position, rotation: [0, 0, 0] });

/** A wire laid straight from a to b, held at its two ends (on parts A and B). */
const straight = (a: Vec3, b: Vec3, slack = 0, radius = 1.5, bend = 6): Chain => buildChain([a, b], [{ at: a, partId: 'A' }, { at: b, partId: 'B' }], [true], Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (1 + slack), radius, bend);
const point = (points: Float32Array, i: number): Vec3 => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
/** The point of a chain laid along x that its tie at `x` holds: the one nearest to it. */
const tieNear = (chain: Chain, x: number): number => Array.from({ length: chain.rest.length / 3 }, (_, i) => i).sort((a, b) => Math.abs(chain.rest[a * 3] - x) - Math.abs(chain.rest[b * 3] - x))[0];
/** Where the held points of a chain are when its parts have moved (each by this much; a part that is not named stands still). */
const heldAt = (chain: Chain, moved: Record<string, Vec3> = {}): Vec3[] => chain.pins.map((p, i) => point(chain.rest, p).map((n, k) => n + (moved[chain.pinParts[i]]?.[k] ?? 0)) as Vec3);
const lengthOf = (points: Float32Array) => {
  let sum = 0;
  for (let i = 0; i + 1 < points.length / 3; i++) sum += Math.hypot(...point(points, i + 1).map((n, k) => n - point(points, i)[k]));
  return sum;
};
const lowest = (points: Float32Array) => Math.min(...Array.from({ length: points.length / 3 }, (_, i) => points[i * 3 + 2]));

describe('the distance grid of a solid', () => {
  const field = distanceField(boxMesh([40, 20, 10]));
  it('is negative inside and positive outside, by how far the surface is', () => {
    // The middle of a 10 mm slab is 5 mm in; between grid points the reading is a little short of that.
    expect(distanceAt(field, 0, 0, 0)).toBeLessThan(-3.5);
    expect(distanceAt(field, 0, 0, 9)).toBeCloseTo(4, 0);
    expect(distanceAt(field, 24, 0, 0)).toBeCloseTo(4, 0);
    expect(distanceAt(field, 18, 0, 0)).toBeCloseTo(-2, 0);
    // Far away it only says "far".
    expect(distanceAt(field, 0, 0, 200)).toBeGreaterThan(5);
  });

  it('knows the way out from deep inside a thick solid', () => {
    const thick = distanceField(boxMesh([60, 60, 60]));
    expect(distanceAt(thick, 0, 0, 0)).toBeLessThan(-20);
    expect(distanceAt(thick, 0, 0, 20)).toBeGreaterThan(distanceAt(thick, 0, 0, 0));
  });
});

describe('a wire as a chain', () => {
  it('is as long as the line it was laid along, plus its slack where its ties can move apart', () => {
    expect(straight([0, 0, 0], [100, 0, 0]).length_mm).toBeCloseTo(100, 3);
    expect(straight([0, 0, 0], [100, 0, 0], 0.1).length_mm).toBeCloseTo(110, 3);
    // Slack only where the span is loose.
    const tied = buildChain([[0, 0, 0], [50, 0, 0], [100, 0, 0]], [{ at: [0, 0, 0], partId: 'A' }, { at: [50, 0, 0], partId: 'A' }, { at: [100, 0, 0], partId: 'B' }], [false, true], 110, 1.5, 6);
    expect(tied.length_mm).toBeCloseTo(110, 0);
    // All of what it has to spare is in the loose stretch: up to the middle tie the wire is as long as it was laid.
    const middle = tieNear(tied, 50);
    const laid = tied.rest[middle * 3];
    expect(Array.from(tied.links.slice(0, middle)).reduce((a, b) => a + b, 0)).toBeCloseTo(laid, 3);
    expect(Array.from(tied.links.slice(middle)).reduce((a, b) => a + b, 0)).toBeCloseTo(110 - laid, 3);
    // That stretch has its ten millimetres more as more points, not as longer links: a wire folds no finer than its points lie.
    expect(Math.max(...tied.links)).toBeLessThan(4.6);
    expect(tied.rest.length / 3 - 1 - middle).toBeGreaterThan((100 - laid) / 4 + 1);
  });

  it('is held at its ties, and beside them where that gives it its direction', () => {
    const tied = buildChain([[0, 0, 0], [50, 0, 0], [100, 0, 0]], [{ at: [0, 0, 0], partId: 'A' }, { at: [50, 0, 0], partId: 'A' }, { at: [100, 0, 0], partId: 'B' }], [false, true], 110, 1.5, 6);
    const last = tied.rest.length / 3 - 1;
    // The tie on the way holds the point of the chain nearest to it.
    const middle = tied.pins[3];
    expect(Math.abs(tied.rest[middle * 3] - 50)).toBeLessThanOrEqual(2);
    // Fast: the ties, the point inward of either end (a plug holds a direction), and beside the tie on the way the one toward the tie it cannot move against.
    // Loosely: the one toward the tie that can move away.
    expect(tied.pins).toEqual([0, 1, middle - 1, middle, middle + 1, last - 1, last]);
    expect(tied.pinParts).toEqual(['A', 'A', 'A', 'A', 'A', 'B', 'B']);
    expect(tied.loosely).toEqual([false, false, false, false, true, false, false]);
    // A held point beside a tie is a link's length from it, also where the stretch has wire to spare.
    expect(tied.rest[(middle + 1) * 3] - tied.rest[middle * 3]).toBeCloseTo(tied.links[middle], 4);
    // A wire of a few points is held at its ties alone.
    const short = buildChain([[0, 0, 0], [12, 0, 0]], [{ at: [0, 0, 0], partId: 'A' }, { at: [12, 0, 0], partId: 'B' }], [true], 12, 1.5, 6);
    expect(short.pins).toEqual([0, 3]);
    expect(short.loosely).toBeUndefined();
  });

  it('lies straight when it is exactly as long as the way between its ties', () => {
    const chain = straight([0, 0, 50], [100, 0, 50]);
    const lie = layChain(chain, heldAt(chain), [], 60);
    expect(lie.stretch_mm).toBe(0);
    // Straight to within what a hair of length is worth: 0.05 mm more wire on 100 mm already hangs 1.4 mm.
    expect(lowest(lie.points)).toBeGreaterThan(48);
    expect(Math.abs(lengthOf(lie.points) - 100)).toBeLessThan(0.15);
  });

  it('hangs when its ties come nearer, and keeps its length', () => {
    const chain = straight([0, 0, 50], [100, 0, 50]);
    const lie = layChain(chain, heldAt(chain, { B: [-20, 0, 0] }), [], 200);
    expect(lie.stretch_mm).toBe(0);
    expect(Math.abs(lengthOf(lie.points) - 100)).toBeLessThan(2);
    // 100 mm of wire between ties 80 mm apart hangs some 25 mm (a chain would: about 27).
    expect(lowest(lie.points)).toBeLessThan(35);
    expect(lowest(lie.points)).toBeGreaterThan(15);
    // The ends are where the ties are.
    expect(point(lie.points, 0)).toEqual([0, 0, 50]);
    expect(point(lie.points, lie.points.length / 3 - 1)).toEqual([80, 0, 50]);
  });

  it('says by how much it is too short when its ties go farther apart than it is long', () => {
    const chain = straight([0, 0, 50], [100, 0, 50]);
    const lie = layChain(chain, heldAt(chain, { B: [12, 0, 0] }), [], 60);
    expect(lie.stretch_mm).toBeGreaterThan(11);
    expect(lie.stretch_mm).toBeLessThan(13);
  });

  it('says so when a solid in its way leaves it no path as short as it is: it does not stretch round it in silence', () => {
    // Exactly as long as the straight way between its ends, and a block stands across that way.
    const chain = straight([0, 0, 0], [100, 0, 0]);
    const wall = block('W', [20, 30, 30], [50, 0, 0]);
    const lie = layChain(chain, heldAt(chain), wallsOf([wall]), 400);
    // Its ends are no farther apart than it is long — and still it does not reach: round the block is longer.
    expect(lie.stretch_mm).toBeGreaterThan(2);
    // Without the block it reaches.
    expect(layChain(chain, heldAt(chain), [], 60).stretch_mm).toBe(0);
  });

  it('comes to rest on a solid under it instead of hanging through it', () => {
    const chain = straight([0, 0, 50], [100, 0, 50], 0.3);
    // A table 20 mm under the ties: free, the wire would hang some 38 mm.
    const table = block('T', [60, 40, 10], [50, 0, 25]);
    const free = layChain(chain, heldAt(chain), [], 300);
    const resting = layChain(chain, heldAt(chain), wallsOf([table]), 300);
    expect(lowest(free.points)).toBeLessThan(22);
    const top = 30;
    for (let i = 0; i < resting.points.length / 3; i++) {
      const [x, , z] = point(resting.points, i);
      if (x > 24 && x < 76) expect(z).toBeGreaterThan(top + chain.radius - 0.7);
    }
    expect(resting.stretch_mm).toBe(0);
  });

  it('goes round a solid that stands in its way', () => {
    // Laid straight through a block, with slack to go round it.
    const chain = straight([0, 0, 0], [100, 0, 0], 0.5);
    const wall = block('W', [20, 30, 30], [50, 0, 0]);
    const lie = layChain(chain, heldAt(chain), wallsOf([wall]), 400);
    for (let i = 0; i < lie.points.length / 3; i++) {
      const [x, y, z] = point(lie.points, i);
      expect(distanceAt(wall.field, x - 50, y, z), `point ${i}`).toBeGreaterThan(chain.radius - 0.8);
    }
    expect(lie.stretch_mm).toBe(0);
  });

  it('does not bend tighter than it may', () => {
    // Both ends side by side, 20 mm apart, each leaving its part straight out, with more wire than the way round: a loop — not a fold.
    const chain = buildChain([[0, 0, 0], [30, 0, 0], [30, 20, 0], [0, 20, 0]], [{ at: [0, 0, 0], partId: 'A' }, { at: [0, 20, 0], partId: 'B' }], [true], 90, 1.5, 8);
    const lie = layChain(chain, heldAt(chain), [], 600);
    let tightest = Infinity;
    for (let i = 1; i + 1 < lie.points.length / 3; i++) {
      const a = point(lie.points, i - 1), b = point(lie.points, i), c = point(lie.points, i + 1);
      const ab = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), bc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), ca = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
      const cross = Math.hypot((b[1] - a[1]) * (c[2] - b[2]) - (b[2] - a[2]) * (c[1] - b[1]), (b[2] - a[2]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[2] - b[2]), (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
      if (cross > 1e-6) tightest = Math.min(tightest, (ab * bc * ca) / (2 * cross));
    }
    // Its bend is 8 mm; with points 4 mm apart the chain keeps to that within a fifth.
    expect(tightest).toBeGreaterThan(6.2);
  });

  it('settles quickly from how it lay a moment ago', () => {
    const chain = straight([0, 0, 50], [300, 0, 50], 0.1);
    const walls = wallsOf([block('A1', [40, 40, 20], [100, 0, 30]), block('A2', [40, 40, 20], [200, 0, 30])]);
    const cold = layChain(chain, heldAt(chain), walls, 200);
    const started = performance.now();
    let lie = cold;
    for (let frame = 0; frame < 20; frame++) lie = layChain(chain, heldAt(chain, { A: [0, 0, frame] }), walls, 6, lie.points);
    const each = (performance.now() - started) / 20;
    expect(lie.stretch_mm).toBeLessThan(1);
    // A frame of one wire among two solids: well under a millisecond on any machine that runs the studio.
    expect(each).toBeLessThan(8);
  });
});
