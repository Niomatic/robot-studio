import { describe, expect, it } from 'vitest';
import { routeLeg, simplifyRoutePoints, type PcbRouteMode } from './pcbRouteGeometry';
import type { Vec2 } from './types';

describe('PCB interaction legs', () => {
  it('keeps the exact off-grid physical pad and grid cursor without mutating either', () => {
    const from: Vec2 = [12.123456789, 8.81726354], to: Vec2 = [30.5, 22];
    const before = structuredClone({ from, to });
    for (const mode of ['free', 'orthogonal', '45'] as const) {
      for (const alternate of [false, true]) {
        const leg = routeLeg(from, to, mode, alternate);
        expect(leg[0]).toEqual(from);
        expect(leg.at(-1)).toEqual(to);
        expect(leg[0]).not.toBe(from);
        expect(leg.at(-1)).not.toBe(to);
      }
    }
    expect({ from, to }).toEqual(before);
    expect(routeLeg(from, to, 'free')).toEqual([from, to]);
  });

  it('switches the orthogonal corner between horizontal-first and vertical-first', () => {
    expect(routeLeg([2, 3], [11, 8], 'orthogonal')).toEqual([[2, 3], [11, 3], [11, 8]]);
    expect(routeLeg([2, 3], [11, 8], 'orthogonal', true)).toEqual([[2, 3], [2, 8], [11, 8]]);
  });

  it('switches the 45-degree corner between diagonal-first and axis-first', () => {
    expect(routeLeg([2, 3], [11, 8], '45')).toEqual([[2, 3], [7, 8], [11, 8]]);
    expect(routeLeg([2, 3], [11, 8], '45', true)).toEqual([[2, 3], [6, 3], [11, 8]]);
    expect(routeLeg([11, 8], [2, 3], '45')).toEqual([[11, 8], [6, 3], [2, 3]]);
  });

  it('constrains every segment in all quadrants, including unequal fractional pad coordinates', () => {
    const from: Vec2 = [6.1234567, 4.817263];
    for (const mode of ['orthogonal', '45'] as const) {
      for (const dx of [-20, -3.125, 0, 3.125, 20]) {
        for (const dy of [-20, -3.125, 0, 3.125, 20]) {
          for (const alternate of [false, true]) {
            const to: Vec2 = [from[0] + dx, from[1] + dy], leg = routeLeg(from, to, mode, alternate);
            expect(leg[0]).toEqual(from);
            expect(leg.at(-1)).toEqual(to);
            for (let i = 1; i < leg.length; i++) {
              const x = Math.abs(leg[i][0] - leg[i - 1][0]), y = Math.abs(leg[i][1] - leg[i - 1][1]);
              expect(x + y).toBeGreaterThan(0);
              expect(x < 1e-12 || y < 1e-12 || (mode === '45' && Math.abs(x - y) < 1e-12)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('has no zero-length vertices for coincident, axis-aligned or diagonal legs', () => {
    for (const mode of ['free', 'orthogonal', '45'] as PcbRouteMode[]) {
      for (const alternate of [false, true]) {
        expect(routeLeg([2, 3], [2, 3], mode, alternate)).toEqual([[2, 3]]);
        expect(routeLeg([2, 3], [2, 11], mode, alternate)).toEqual([[2, 3], [2, 11]]);
        expect(routeLeg([2, 3], [-11, 3], mode, alternate)).toEqual([[2, 3], [-11, 3]]);
        if (mode !== 'orthogonal') expect(routeLeg([2, 3], [-2, -1], mode, alternate)).toEqual([[2, 3], [-2, -1]]);
        if (mode === '45') expect(routeLeg([100, 100], [0.1, 0.1], mode, alternate)).toEqual([[100, 100], [0.1, 0.1]]);
      }
    }
  });
});

describe('PCB point simplification', () => {
  it('removes duplicate and forward collinear points while keeping true bends and reversals', () => {
    const points: Vec2[] = [[0, 0], [0, 0], [1, 1], [2, 2], [2, 2], [3, 2], [2, 2], [2, 4]];
    const before = structuredClone(points);
    expect(simplifyRoutePoints(points)).toEqual([[0, 0], [2, 2], [3, 2], [2, 2], [2, 4]]);
    expect(points).toEqual(before);
    expect(simplifyRoutePoints([])).toEqual([]);
    expect(simplifyRoutePoints([[1, 1], [1, 1]])).toEqual([[1, 1]]);
  });

  it('absorbs floating arithmetic noise while retaining small intentional bends and endpoints', () => {
    expect(simplifyRoutePoints([[0, 0], [0.1 + 0.2, 0.3], [1, 1]])).toEqual([[0, 0], [1, 1]]);
    const small: Vec2[] = [[0, 0], [1e-9, 0], [1e-9, 1e-9]];
    expect(simplifyRoutePoints(small)).toEqual(small);
    const endpoints: Vec2[] = [[0.123456789, 0.987654321], [0.1234567890001, 0.987654321]];
    expect(simplifyRoutePoints(endpoints)).toEqual(endpoints);
  });
});

