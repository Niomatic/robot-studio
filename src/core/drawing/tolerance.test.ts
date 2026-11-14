import { describe, expect, it } from 'vitest';
import { featureLimits, fitKind, fitLimits, formatLimits, generalTolerance, normalizeTolerances } from './tolerance';

/**
 * The limit deviations below were read from the tables of ISO 286-2:1988 (as reprinted in
 * IS 919-2:1993) at these nominal sizes, in micrometres [upper, lower] — not worked out by
 * the code under test. Checked against a second published table on 2026-11-14.
 */
const SIZES = [2.5, 5, 8, 15, 25, 40, 65, 100];
const PUBLISHED: Record<string, [number, number][]> = {
  H7: [[10, 0], [12, 0], [15, 0], [18, 0], [21, 0], [25, 0], [30, 0], [35, 0]],
  H8: [[14, 0], [18, 0], [22, 0], [27, 0], [33, 0], [39, 0], [46, 0], [54, 0]],
  H11: [[60, 0], [75, 0], [90, 0], [110, 0], [130, 0], [160, 0], [190, 0], [220, 0]],
  K7: [[0, -10], [3, -9], [5, -10], [6, -12], [6, -15], [7, -18], [9, -21], [10, -25]],
  M7: [[-2, -12], [0, -12], [0, -15], [0, -18], [0, -21], [0, -25], [0, -30], [0, -35]],
  N7: [[-4, -14], [-4, -16], [-4, -19], [-5, -23], [-7, -28], [-8, -33], [-9, -39], [-10, -45]],
  P7: [[-6, -16], [-8, -20], [-9, -24], [-11, -29], [-14, -35], [-17, -42], [-21, -51], [-24, -59]],
  JS7: [[5, -5], [6, -6], [7.5, -7.5], [9, -9], [10.5, -10.5], [12.5, -12.5], [15, -15], [17.5, -17.5]],
  g6: [[-2, -8], [-4, -12], [-5, -14], [-6, -17], [-7, -20], [-9, -25], [-10, -29], [-12, -34]],
  f7: [[-6, -16], [-10, -22], [-13, -28], [-16, -34], [-20, -41], [-25, -50], [-30, -60], [-36, -71]],
  h6: [[0, -6], [0, -8], [0, -9], [0, -11], [0, -13], [0, -16], [0, -19], [0, -22]],
  k6: [[6, 0], [9, 1], [10, 1], [12, 1], [15, 2], [18, 2], [21, 2], [25, 3]],
  m6: [[8, 2], [12, 4], [15, 6], [18, 7], [21, 8], [25, 9], [30, 11], [35, 13]],
  n6: [[10, 4], [16, 8], [19, 10], [23, 12], [28, 15], [33, 17], [39, 20], [45, 23]],
  p6: [[12, 6], [20, 12], [24, 15], [29, 18], [35, 22], [42, 26], [51, 32], [59, 37]],
  e8: [[-14, -28], [-20, -38], [-25, -47], [-32, -59], [-40, -73], [-50, -89], [-60, -106], [-72, -126]],
  d9: [[-20, -45], [-30, -60], [-40, -76], [-50, -93], [-65, -117], [-80, -142], [-100, -174], [-120, -207]],
  js6: [[3, -3], [4, -4], [4.5, -4.5], [5.5, -5.5], [6.5, -6.5], [8, -8], [9.5, -9.5], [11, -11]],
};

describe('tolerances: ISO 286 classes', () => {
  it.each(Object.keys(PUBLISHED))('%s has the published limit deviations at every size', (cls) => {
    for (const [i, size] of SIZES.entries()) {
      const { upper, lower } = fitLimits(cls, size);
      expect([Math.round(upper * 1e4) / 10, Math.round(lower * 1e4) / 10], `${cls} at ${size} mm`).toEqual(PUBLISHED[cls][i]);
    }
  });

  it('follows the exceptions the standard prints', () => {
    // 286-2 table 8, over 3 up to 6 mm.
    expect(fitLimits('K6', 5)).toEqual({ upper: 0.002, lower: -0.006 });
    expect(fitLimits('K8', 5)).toEqual({ upper: 0.005, lower: -0.013 });
    // M6 over 250 up to 315 mm is −9 / −41, not the −11 the rule would give.
    expect(fitLimits('M6', 300)).toEqual({ upper: -0.009, lower: -0.041 });
    // N above IT8 has no fundamental deviation over 3 mm, and keeps −4 µm below.
    expect(fitLimits('N9', 5).upper).toBe(0);
    expect(fitLimits('N9', 2.5).upper).toBe(-0.004);
    // A size on the border belongs to the range it ends.
    expect(fitLimits('H7', 6)).toEqual({ upper: 0.012, lower: 0 });
  });

  it('tells a hole class from a shaft class and refuses what it cannot work out', () => {
    expect(fitKind('H7')).toBe('hole');
    expect(fitKind('js6')).toBe('shaft');
    expect(() => fitLimits('Js7', 10)).toThrow(/not a tolerance class/);
    expect(() => fitLimits('X7', 10)).toThrow(/not a tolerance class/);
    expect(() => fitLimits('H3', 10)).toThrow(/not a tolerance class/);
    expect(() => fitLimits('K9', 10)).toThrow(/up to K8/);
    expect(() => fitLimits('k8', 10)).toThrow(/k5/);
    expect(() => fitLimits('H7', 600)).toThrow(/up to 500 mm/);
    expect(() => fitLimits('N9', 0.8)).toThrow(/1 mm/);
  });
});

describe('tolerances: ISO 2768-1 general classes', () => {
  it('gives the ± of table 1, and nothing where the table is empty', () => {
    expect([0.5, 3, 6, 30, 120, 400, 1000, 2000].map((size) => generalTolerance('m', size))).toEqual([0.1, 0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2]);
    expect(generalTolerance('f', 25)).toBe(0.1);
    expect(generalTolerance('c', 125)).toBe(1.2);
    expect(generalTolerance('v', 2)).toBeNull();
    expect(generalTolerance('f', 3000)).toBeNull();
    expect(generalTolerance('m', 0.4)).toBeNull();
    expect(generalTolerance('m', 5000)).toBeNull();
  });
});

describe('tolerances: as data on a made part', () => {
  it('keeps what is valid and says what is not', () => {
    const ok = normalizeTolerances({ tolerance: 'm', ra_um: 3.2, finish: ' as printed ', revision: 'B', tolerances: [{ feature: 'hole', diameter: 8, near: [0, 0, -40], fit: 'H7', ra_um: 1.6 }, { feature: 'shaft', diameter: 12, limits: [0, -0.05] }] });
    expect(ok).toEqual({ tolerance: 'm', ra_um: 3.2, finish: 'as printed', revision: 'B', tolerances: [{ feature: 'hole', diameter: 8, near: [0, 0, -40], fit: 'H7', ra_um: 1.6 }, { feature: 'shaft', diameter: 12, limits: [0, -0.05] }] });
    expect(featureLimits(ok.tolerances![0])).toEqual({ upper: 0.015, lower: 0 });
    expect(featureLimits(ok.tolerances![1])).toEqual({ upper: 0, lower: -0.05 });
    expect(normalizeTolerances({ process: '3d-print' })).toEqual({});
    expect(() => normalizeTolerances({ tolerance: 'x' })).toThrow(/ISO 2768-1 class/);
    expect(() => normalizeTolerances({ tolerances: [{ feature: 'hole', diameter: 8, fit: 'h7' }] })).toThrow(/shaft class/);
    expect(() => normalizeTolerances({ tolerances: [{ feature: 'hole', diameter: 8 }] })).toThrow(/says nothing/);
    expect(() => normalizeTolerances({ tolerances: [{ feature: 'hole', diameter: 8, limits: [-0.1, 0.1] }] })).toThrow(/upper ≥ lower/);
    expect(() => normalizeTolerances({ tolerances: [{ feature: 'hole', diameter: 8, fit: 'H7', limits: [0.1, 0] }] })).toThrow(/not both/);
  });

  it('writes limits the way a drawing does', () => {
    expect(formatLimits({ upper: 0.1, lower: -0.1 })).toBe('±0.1');
    expect(formatLimits({ upper: 0.015, lower: 0 })).toBe('+0.015 / 0');
    expect(formatLimits({ upper: -0.005, lower: -0.014 })).toBe('−0.005 / −0.014');
  });
});
