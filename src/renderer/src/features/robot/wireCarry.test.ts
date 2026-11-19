import { describe, expect, it } from 'vitest';
import type { Pose } from '@core/joints';
import { WireCarrier, carried, heldAfter, type HeldWire, type Lying } from './wireCarry';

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

describe('what the window holds of the wires after an answer of the server', () => {
  const made = new Map([
    ['W1', 'a'],
    ['W2', 'b'],
    ['W3', 'c'],
  ]);
  const laid = (key: string, z = 0): Lying => ({ key, points: [0, 0, z, 10, 0, z], pins: [{ at: 0, part: 'A' }, { at: 1, part: 'B' }] });
  const first = new Map([['A', pose([0, 0, 0])]]);
  const second = new Map([['A', pose([0, 0, 5])]]);

  it('holds a wire that came with where the parts stood for it, and keeps the others as they last lay', () => {
    const one = heldAfter({}, { W1: laid('k1'), W2: laid('k2') }, first, made);
    expect(Object.keys(one)).toEqual(['W1', 'W2']);
    expect(one.W1).toEqual({ lying: laid('k1'), poses: first, made: 'a' });
    // The pose is another: W1 has come for it; W2 is still being laid and W3 has never been — W2 keeps its shape and what it was laid for.
    const two = heldAfter(one, { W1: laid('k1b', 5) }, second, made);
    expect(two.W1.lying.key).toBe('k1b');
    expect(two.W1.poses).toBe(second);
    expect(two.W2).toBe(one.W2);
    expect(two.W3).toBeUndefined();
    // Asked again, nothing new: the very record, so nothing is drawn again for the answer.
    expect(heldAfter(two, {}, second, made)).toBe(two);
  });

  it('keeps the list of points of a wire that came again as it lay', () => {
    const one = heldAfter({}, { W1: laid('k1') }, first, made);
    const two = heldAfter(one, { W1: laid('k9') }, second, made);
    expect(two.W1).not.toBe(one.W1);
    expect(two.W1.lying.key).toBe('k9');
    expect(two.W1.lying.points).toBe(one.W1.lying.points);
  });

  it('lets go of a wire that is gone or was made anew', () => {
    const one: Record<string, HeldWire> = heldAfter({}, { W1: laid('k1'), W2: laid('k2'), W3: laid('k3') }, first, made);
    // W2 has another route now, W3 is no wire of the robot any more.
    const two = heldAfter(one, {}, first, new Map([['W1', 'a'], ['W2', 'b2']]));
    expect(Object.keys(two)).toEqual(['W1']);
    expect(two.W1).toBe(one.W1);
    // Its new shape comes: held as what the wire is now.
    const three = heldAfter(two, { W2: laid('k2b') }, first, new Map([['W1', 'a'], ['W2', 'b2']]));
    expect(three.W2.made).toBe('b2');
  });
});
