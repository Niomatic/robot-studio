import { describe, expect, it } from 'vitest';
import { clearanceIssue, clearancePairs, type DistanceResult } from './clearance';
import type { Bounds } from './types';

const box = (x: number, y = 0): Bounds => ({ min: [x, y, 0], max: [x + 10, y + 10, 10] });
const measured: DistanceResult = { status: 'separated', distance_mm: 0.2, pointA: [10, 0, 0], pointB: [10.2, 0, 0] };
const pose = { position: [100, 20, 0] as [number, number, number], rotation: [0, 0, 90] as [number, number, number] };

describe('clearance query helpers', () => {
  it('includes near separated parts, touching and overlap without testing distant boxes', () => {
    expect(clearancePairs([box(0), box(10.2), box(30)], 0.3)).toEqual([[0, 1]]);
    expect(clearancePairs([box(0), box(10), box(9)], 0)).toEqual([[0, 1], [0, 2], [1, 2]]);
    expect(clearancePairs([box(0), box(11, 11)], 1)).toEqual([]);
    expect(clearancePairs([box(0), box(11, 11)], Math.SQRT2)).toEqual([[0, 1]]);
  });

  it('rejects an invalid minimum gap', () => {
    for (const value of [-1, NaN, Infinity]) expect(() => clearancePairs([], value)).toThrow(/clearance/);
  });

  it('locates an insufficient gap in world coordinates and leaves an adequate gap alone', () => {
    const issue = clearanceIssue('P1', 'P2', measured, 0.5, pose, (id) => id);
    expect(issue).toMatchObject({ code: 'assembly.clearance', severity: 'warning', parts: ['P1', 'P2'], at: [100, 30.1, 0] });
    expect(issue?.message).toContain('0.2 mm clearance');
    expect(clearanceIssue('P1', 'P2', measured, 0.2, pose, (id) => id)).toBeNull();
  });

  it('keeps failed checks distinct from zero clearance and reports overlap even for a zero requested gap', () => {
    const failed = clearanceIssue('P1', 'P2', { status: 'failed', error: 'Broken solid' }, 1, pose, (id) => id);
    expect(failed).toMatchObject({ severity: 'info', code: 'assembly.clearance_unchecked' });
    expect(failed?.message).toContain('Broken solid');
    expect(failed?.at).toBeUndefined();
    expect(clearanceIssue('P1', 'P2', { ...measured, status: 'overlap', distance_mm: 0, volume_mm3: 3 }, 0, pose, (id) => id)).toMatchObject({ severity: 'error', volume_mm3: 3 });
    expect(clearanceIssue('P1', 'P2', { ...measured, status: 'touching', distance_mm: 0 }, 0, pose, (id) => id)).toBeNull();
  });
});
