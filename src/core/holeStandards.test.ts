import { describe, expect, it } from 'vitest';
import { CLEARANCE_FITS, STANDARD_HOLE_KINDS, holePresetSizes, normalizeHolePreset, resolveHolePreset } from './holeStandards';

describe('Hole Wizard metric catalog', () => {
  it('keeps each catalog definition consistent with the reference stored in a feature', () => {
    for (const kind of STANDARD_HOLE_KINDS) {
      for (const size of holePresetSizes(kind)) {
        for (const fit of kind === 'clearance' ? CLEARANCE_FITS : [undefined]) {
          const preset = fit ? { kind, size, fit } : { kind, size };
          const { diameter, profile } = resolveHolePreset(preset);
          expect(normalizeHolePreset(preset, diameter, profile)).toEqual(preset);
        }
      }
    }
  });

  it('resolves the ISO 273 clearance series and the DIN seats of specific screw heads', () => {
    expect(CLEARANCE_FITS.map(fit => resolveHolePreset({ kind: 'clearance', size: 'M12', fit }).diameter)).toEqual([13, 13.5, 14.5]);
    expect(normalizeHolePreset({ kind: 'clearance', size: 'M3' }, 3.4)).toEqual({ kind: 'clearance', size: 'M3', fit: 'medium' });
    expect(resolveHolePreset({ kind: 'counterbore', size: 'M6' })).toMatchObject({ diameter: 6.6, profile: { type: 'counterbore', diameter: 11, depth: 6.4 } });
    expect(resolveHolePreset({ kind: 'counterbore', size: 'M8' }).profile).toEqual({ type: 'counterbore', diameter: 15, depth: 8.6 });
    expect(resolveHolePreset({ kind: 'countersink', size: 'M4' })).toMatchObject({ diameter: 4.5, profile: { type: 'countersink', angle: 90, diameter: 9.18 } });
    expect(() => resolveHolePreset({ kind: 'countersink', size: 'M2' })).toThrow('Unknown countersink preset size');
  });

  it('resolves tabulated cutting-tap drills and preserves partial or modeled threads', () => {
    const preset = { kind: 'tapped', size: 'M6x0.75' } as const;
    expect(resolveHolePreset(preset)).toMatchObject({ diameter: 6, pitch: 0.75, tapDrill: 5.2, profile: { type: 'tapped', thread: 'M6x0.75', representation: 'tap-drill' } });
    expect(normalizeHolePreset(preset, 6, { type: 'tapped', thread: 'M6 × 0.75', depth: 7, representation: 'modeled' })).toEqual(preset);
    expect(() => normalizeHolePreset(preset, 6, { type: 'tapped', thread: 'M6' })).toThrow('does not match');
  });

  it('rejects incorrect seat dimensions, erroneous fits and unrecognised stored references', () => {
    expect(() => normalizeHolePreset({ kind: 'counterbore', size: 'M4' }, 4.5, { type: 'counterbore', diameter: 8, depth: 4 })).toThrow('does not match');
    expect(() => normalizeHolePreset({ kind: 'countersink', size: 'M3' }, 3.4, { type: 'countersink', diameter: 6.94, angle: 82 })).toThrow('does not match');
    expect(() => normalizeHolePreset({ kind: 'clearance', size: 'M6' }, 6)).toThrow('does not match');
    expect(() => resolveHolePreset({ kind: 'counterbore', size: 'M3', fit: 'fine' })).toThrow('Only a clearance preset');
    expect(() => normalizeHolePreset({ kind: 'typo', size: 'M4' }, 4)).toThrow('Unknown hole preset kind');
  });
});
