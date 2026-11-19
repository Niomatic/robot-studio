import { describe, expect, it } from 'vitest';
import type { Pose } from '@core/joints';
import { WireCarrier, carried, type Lying } from './wireCarry';

const pose = (position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): Pose => ({ position, rotation });

/** Five points along x, 10 apart; tied at its two ends and in the middle. */
const wire: Lying = {
  points: [0, 0, 0, 10, 0, 0, 20, 0, 0, 30, 0, 0, 40, 0, 0],
  pins: [
    { at: 0, part: 'A' },
    { at: 2, part: 'B' },
    { at: 4, part: 'C' },
  ],
};
const point = (points: number[], i: number) => points.slice(i * 3, i * 3 + 3);

describe('a wire carried along by the parts it is tied to', () => {
  it('is the very list it lay as while none of its parts has moved', () => {
    const stand = [pose([0, 0, 0]), pose([20, 0, 0]), pose([40, 0, 0])];
    expect(carried(wire, stand, stand)).toBe(wire.points);
    // Other objects that say the same place, and a part that is not there: nothing moved either.
    expect(carried(wire, stand, [pose([0, 0, 0]), pose([20, 0, 0]), undefined])).toBe(wire.points);
  });

  it('takes each tie with its part and shares the move out between two ties', () => {
    const then = [pose([0, 0, 0]), pose([20, 0, 0]), pose([40, 0, 0])];
    // The part at the far end goes up by 8.
    const up = carried(wire, then, [then[0], then[1], pose([40, 0, 8])]);
    expect(up).not.toBe(wire.points);
    expect([0, 1, 2, 3, 4].map((i) => point(up, i)[2])).toEqual([0, 0, 0, 4, 8]);
    expect(wire.points[14]).toBe(0);
    // The part in the middle turns a quarter about the first tie: its tie swings round with it, its neighbours follow half-way.
    const turned = carried(wire, [then[0], pose([0, 0, 0]), then[2]], [then[0], pose([0, 0, 0], [0, 0, 90]), then[2]]);
    point(turned, 2).forEach((n, k) => expect(n).toBeCloseTo([0, 20, 0][k], 6));
    point(turned, 1).forEach((n, k) => expect(n).toBeCloseTo([0, 10, 0][k], 6));
    point(turned, 3).forEach((n, k) => expect(n).toBeCloseTo([20, 10, 0][k], 6));
    expect(point(turned, 0)).toEqual([0, 0, 0]);
    expect(point(turned, 4)).toEqual([40, 0, 0]);
  });

  it('carries a wire again only when its shape or one of its parts is another object', () => {
    const carrier = new WireCarrier();
    const then = new Map([
      ['A', pose([0, 0, 0])],
      ['B', pose([20, 0, 0])],
      ['C', pose([40, 0, 0])],
    ]);
    const now = new Map(then);
    now.set('C', pose([40, 0, 8]));
    const first = carrier.carry('W1', wire, (id) => then.get(id), (id) => now.get(id));
    expect(first[14]).toBe(8);
    // Asked again with the same objects: the same list, so whoever draws it leaves it.
    expect(carrier.carry('W1', wire, (id) => then.get(id), (id) => now.get(id))).toBe(first);
    // The part moves on: carried again.
    now.set('C', pose([40, 0, 12]));
    const next = carrier.carry('W1', wire, (id) => then.get(id), (id) => now.get(id));
    expect(next).not.toBe(first);
    expect(next[14]).toBe(12);
    // Laid anew (another object, the same points) where the parts stand now: it lies as it was laid.
    const anew = { ...wire };
    expect(carrier.carry('W1', anew, (id) => now.get(id), (id) => now.get(id))).toBe(anew.points);
    // A wire that is gone is forgotten: asked for again, it is carried afresh.
    const kept = carrier.carry('W2', wire, (id) => then.get(id), (id) => now.get(id));
    carrier.keep(new Set(['W1']));
    const again = carrier.carry('W2', wire, (id) => then.get(id), (id) => now.get(id));
    expect(again).toEqual(kept);
    expect(again).not.toBe(kept);
  });
});
