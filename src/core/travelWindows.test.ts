import { describe, expect, it } from 'vitest';
import { bearings, crossingSamples, type Polar } from './travelWindows';

const rect = (x0: number, y0: number, x1: number, y1: number, turn = 0): Polar => ({ box: { min: [x0, y0, 0], max: [x1, y1, 1] }, turn, r0: 0, r1: Infinity });
const round = (arcs: [number, number][] | null) => arcs?.map((a) => a.map((v) => Math.round(v * 100) / 100));

describe('travel windows', () => {
  it('gives the bearings a box spans between two distances from the axis', () => {
    // A link out along x: one arc across bearing 0, joined over the wrap.
    expect(round(bearings(rect(60, -5, 100, 5), 0, Infinity))).toEqual([[-4.76, 4.76]]);
    // Turned with its frame.
    expect(round(bearings(rect(60, -5, 100, 5, 90), 0, Infinity))).toEqual([[85.24, 94.76]]);
    // Round the axis it has every bearing — unless only its far ends can meet the other part.
    expect(bearings(rect(-100, -5, 100, 5), 0, 70)).toBeNull();
    expect(round(bearings(rect(-100, -5, 100, 5), 65, 70))).toEqual([[-4.41, 4.41], [175.59, 184.41]]);
    // Nothing of it lies that far out.
    expect(bearings(rect(60, -5, 100, 5), 150, 200)).toEqual([]);
  });

  it('adds a sample in the middle of a window no step falls well inside', () => {
    const steps = [0, 27, 54, 81];
    expect(crossingSamples(steps, [[36, 45]])).toEqual([40.5]);
    // A step in its middle half serves: 27 for 20 … 36, not for 10 … 20.
    expect(crossingSamples(steps, [[10, 20], [20, 36]])).toEqual([15]);
    // Windows that share a middle share the sample.
    expect(crossingSamples(steps, [[36, 45], [38, 44]])).toEqual([40.5]);
    // Beyond the travel it is tested at the end already.
    expect(crossingSamples(steps, [[78, 90]])).toEqual([]);
  });
});
