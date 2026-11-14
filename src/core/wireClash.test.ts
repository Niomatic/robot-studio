import { describe, expect, it } from 'vitest';
import { wireClash, clashIssue, settleRoute, type Obstacle } from './wireClash';
import { isInside, meshField, probe } from './meshField';
import { routeLine } from './routes';
import type { RoutePoint, Vec3 } from './types';

/** A closed box as a triangle mesh, centred on the origin of its own frame. */
function boxField(size: Vec3) {
  const [x, y, z] = size.map((n) => n / 2);
  const corners = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
  return meshField({ positions: new Float32Array(corners.flat()), indices: new Uint32Array(faces.flat()) });
}

const block = (partId: string, size: Vec3, position: Vec3, rotation: Vec3 = [0, 0, 0]): Obstacle => ({ partId, name: `Block ${partId}`, field: boxField(size), position, rotation });
const straight = (from: Vec3, to: Vec3) => routeLine([from, to], 8);

describe('a point and a solid', () => {
  const box = boxField([20, 10, 6]);
  it('knows inside from outside', () => {
    expect(isInside(box, [0, 0, 0])).toBe(true);
    expect(isInside(box, [9.9, 4.9, 2.9])).toBe(true);
    expect(isInside(box, [10.1, 0, 0])).toBe(false);
    expect(isInside(box, [0, 0, 3.1])).toBe(false);
  });

  it('measures to the surface: negative inside, with the nearest point', () => {
    expect(probe(box, [0, 0, 8], 10)).toMatchObject({ distance: 5, nearest: [0, 0, 3] });
    const inside = probe(box, [0, 0, 1], 0)!;
    expect(inside.distance).toBeCloseTo(-2);
    expect(inside.nearest[2]).toBeCloseTo(3);
    // Outside and farther than asked about: nothing to say.
    expect(probe(box, [0, 0, 30], 5)).toBeNull();
  });
});

describe('a wire and the solids around it', () => {
  it('finds the stretch that runs through a solid: where, how long, how deep, and the way out', () => {
    // A 4 mm wire straight through a 20 mm block, 1 mm above its middle.
    const { hits } = wireClash(straight([-50, 0, 1], [50, 0, 1]), 2, ['A', 'B'], [block('P1', [20, 30, 10], [0, 0, 0])]);
    expect(hits).toHaveLength(1);
    const [hit] = hits;
    expect(hit).toMatchObject({ part: 'P1', through: true });
    expect(hit.from_mm).toBeGreaterThan(36);
    expect(hit.from_mm).toBeLessThan(40);
    // The block is 20 long, and the wire's skin is in it for its own radius before and after.
    expect(hit.length_mm).toBeGreaterThan(20);
    expect(hit.length_mm).toBeLessThan(26);
    // Centre line 4 mm under the top face, plus its radius.
    expect(hit.depth_mm).toBeCloseTo(6, 0);
    // The shortest way out is up: to the top face, then its radius and a little air.
    expect(hit.clear_by[0]).toBeCloseTo(0, 0);
    expect(hit.clear_by[2]).toBeCloseTo(7, 0);
    expect(clashIssue({ id: 'W1', name: 'Lead' }, hit)).toMatchObject({ severity: 'error', code: 'wire.through', parts: ['W1', 'P1'] });
  });

  it('tells a wire pressed into a solid from one lying on it', () => {
    const plate = block('P1', [40, 40, 4], [0, 0, 0]);
    // Lying on the top face: centre line one radius above it.
    expect(wireClash(straight([-30, 0, 4], [30, 0, 4]), 2, ['A', 'B'], [plate]).hits).toEqual([]);
    // Sunk 1.2 mm into it: its centre is still outside, so it is pressed in, not through.
    const { hits } = wireClash(straight([-30, 0, 2.8], [30, 0, 2.8]), 2, ['A', 'B'], [plate]);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ through: false });
    expect(hits[0].depth_mm).toBeCloseTo(1.2, 1);
    expect(clashIssue({ id: 'W1', name: 'Lead' }, hits[0]).severity).toBe('warning');
  });

  it('takes the overlap at an end with the part the wire joins as its connection, not as a clash', () => {
    const servo = block('M1', [20, 20, 20], [0, 0, 0]);
    const driver = block('DRV1', [20, 20, 6], [100, 0, 0]);
    // It starts inside the servo and ends inside the driver.
    const line = straight([0, 0, 0], [100, 0, 0]);
    const joined = wireClash(line, 2, ['M1', 'DRV1'], [servo, driver]);
    expect(joined.hits).toEqual([]);
    expect(joined.connections.map((c) => `${c.end}:${c.part}`).sort()).toEqual(['end:DRV1', 'start:M1']);
    expect(joined.connections[0].overlap_mm).toBeGreaterThan(9);
    // The same line for a wire that joins other parts runs through both.
    expect(wireClash(line, 2, ['X', 'Y'], [servo, driver]).hits.map((h) => h.part).sort()).toEqual(['DRV1', 'M1']);
  });

  it('does not take a wire that comes back into the part it left as connected there', () => {
    const body = block('P1', [30, 30, 30], [0, 0, 0]);
    // Out of the body, round, and back through it on the way to somewhere else.
    const line = routeLine([[0, 0, 0], [40, 0, 0], [40, 0, 40], [-60, 0, -20]], 6);
    const { hits, connections } = wireClash(line, 1.5, ['P1', 'Z'], [body]);
    expect(connections).toHaveLength(1);
    expect(hits).toHaveLength(1);
    expect(hits[0].from_mm).toBeGreaterThan(60);
  });

  it('follows a solid that is turned and moved', () => {
    // The same block, stood on end 200 mm away: the wire there goes through it the short way.
    const turned = block('P1', [20, 30, 10], [200, 0, 0], [0, 90, 0]);
    const { hits } = wireClash(straight([150, 0, 0], [250, 0, 0]), 2, ['A', 'B'], [turned]);
    expect(hits).toHaveLength(1);
    expect(hits[0].length_mm).toBeGreaterThan(10);
    expect(hits[0].length_mm).toBeLessThan(16);
  });
});

describe('moving a roughly laid wire clear', () => {
  it('ties it down on the solid it ran through, just outside it, and leaves the ends alone', () => {
    const plate = block('P1', [30, 60, 8], [0, 0, 0]);
    const post = block('P2', [6, 6, 6], [-60, 0, 0]);
    const far = block('P3', [6, 6, 6], [60, 0, 0]);
    const obstacles = [plate, post, far];
    // From one post to the other, straight through the plate between them, a little above its middle.
    const route: RoutePoint[] = [{ partId: 'P2' }, { partId: 'P3' }];
    const pose: Record<string, Vec3> = { P1: [0, 0, 0], P2: [-60, 0, 1], P3: [60, 0, 1] };
    const worldOf = (r: RoutePoint[]): Vec3[] => r.map((p) => [pose[p.partId][0] + (p.at?.[0] ?? 0), pose[p.partId][1] + (p.at?.[1] ?? 0), pose[p.partId][2] + (p.at?.[2] ?? 0)]);
    const before = wireClash(routeLine(worldOf(route), 7.5), 1.8, ['P2', 'P3'], obstacles);
    expect(before.hits.map((h) => h.part)).toEqual(['P1']);

    const settled = settleRoute(route, worldOf, 7.5, 1.8, obstacles);
    expect(settled.left).toEqual([]);
    expect(settled.added).toBeGreaterThan(0);
    // The ends are where they were, and every new tie is on the plate, above it.
    expect(settled.route[0]).toEqual(route[0]);
    expect(settled.route[settled.route.length - 1]).toEqual(route[1]);
    const ties = settled.route.slice(1, -1);
    expect(ties.every((t) => t.partId === 'P1' && t.at![2] > 4 + 1.8)).toBe(true);
    expect(wireClash(routeLine(worldOf(settled.route), 7.5), 1.8, ['P2', 'P3'], obstacles).hits).toEqual([]);
  });
});
