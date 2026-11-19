import { describe, expect, it } from 'vitest';
import { fade, ribbonIndex, writeRibbon } from './traceRibbon';

describe('a trail as it is drawn (brief 199)', () => {
  it('is lit at its head and dies away to nothing at its tail', () => {
    expect(fade(0)).toBe(0);
    expect(fade(1)).toBe(1);
    expect(fade(0.5)).toBeLessThan(0.5);
  });

  it('is a ribbon facing the eye, full width at its head and thinner at its tail', () => {
    const points: [number, number, number][] = [[0, 0, 0], [10, 0, 0], [20, 0, 0]];
    const positions = new Float32Array(18);
    const colors = new Float32Array(24);
    // Seen from above: the ribbon lies across the trail in the ground plane.
    expect(writeRibbon(points, [10, 0, 500], 4, [1, 0.5, 0], 0.8, positions, colors)).toBe(3);
    const across = (i: number) => Math.abs(positions[i * 6 + 1] - positions[i * 6 + 4]);
    expect(across(2)).toBeCloseTo(4);
    expect(across(0)).toBeCloseTo(0.8);
    expect(positions[2]).toBeCloseTo(0);
    expect([colors[0], colors[1], colors[2], colors[3]]).toEqual([1, 0.5, 0, 0]);
    expect(colors[2 * 8 + 3]).toBeCloseTo(0.8);
  });

  it('joins each point to the next with two triangles', () => {
    expect(ribbonIndex(3)).toEqual([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  });
});
