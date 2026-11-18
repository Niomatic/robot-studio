import { describe, expect, it } from 'vitest';
import { poleOf } from './pcbZoneLabels';

describe('where a region writes its net (brief 168)', () => {
  it('finds the middle of a plain rectangle, as far as its short side allows', () => {
    const pole = poleOf({ outer: [[0, 0], [40, 0], [40, 10], [0, 10]], holes: [] })!;
    expect(pole.radius).toBeCloseTo(5, 0);
    expect(pole.at[1]).toBeCloseTo(5, 0);
  });

  it('keeps away from the holes a pour clears round other copper', () => {
    // A hole over the left half: the emptiest place is in the right half.
    const pole = poleOf({ outer: [[0, 0], [60, 0], [60, 20], [0, 20]], holes: [[[2, 2], [28, 2], [28, 18], [2, 18]]] })!;
    expect(pole.at[0]).toBeGreaterThan(30);
    expect(pole.radius).toBeGreaterThan(8);
  });

  it('is nothing for an island with no area', () => {
    expect(poleOf({ outer: [[0, 0], [10, 0], [20, 0]], holes: [] })).toBeNull();
  });
});
