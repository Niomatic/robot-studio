import { describe, expect, it } from 'vitest';
import type { Bounds, Manufacturing } from '@core/types';
import { laserSheetFeature, usesOnlyLaser } from './laserTools';

describe('laser tools in the shared part editor', () => {
  const stock: Manufacturing = { process: 'laser-cut', stock: { form: 'sheet', size: [1.5] }, steps: [{ op: 'laser' }] };
  const bounds: Bounds = { min: [-20, -20, 0], max: [20, 20, 1.5] };

  it('uses the specified sheet thickness for both the profile and a cut', () => {
    const profile = { op: 'extrude', height: 8, plane: 'YZ', sketch: { type: 'rect', width: 40, height: 40 } } as const;
    const base = laserSheetFeature(profile, [], bounds, stock);
    expect(base).toMatchObject({ height: 1.5, plane: 'XY', offset: 0, mode: 'add' });
    expect(laserSheetFeature(profile, [base], bounds, stock)).toMatchObject({ height: 1.5, plane: 'XY', offset: 0, mode: 'cut' });
    expect(laserSheetFeature({ op: 'hole', at: [2, 4, 10], diameter: 3, depth: 2 }, [base], bounds, stock)).toMatchObject({ at: [2, 4, 1.5], axis: [0, 0, -1], depth: undefined });
  });

  it('restores the regular tools when bending or other machining is in the route', () => {
    expect(usesOnlyLaser(stock)).toBe(true);
    expect(usesOnlyLaser({ ...stock, steps: [{ op: 'laser' }, { op: 'bend' }] })).toBe(false);
    expect(usesOnlyLaser({ ...stock, steps: [{ op: 'laser' }, { op: 'thread' }] })).toBe(false);
  });
});
