import { describe, expect, it } from 'vitest';
import type { ModuleDef } from './types';
import { normalizePcbFootprint, resolvedFootprint, type PcbFootprint } from './pcbFootprint';

const provenance = { manufacturer: 'Test manufacturer', mpn: 'Example', revision: 'A', url: 'https://example.com/board' };
function module(footprint?: PcbFootprint): ModuleDef {
  return { id: 'fixture', name: 'Fixture', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'GND', name: 'GND', kind: 'ground', pos: [-2.54, 0] }, { id: 'PWM0', name: 'PWM0', kind: 'output', pos: [2.54, 0] }], footprint };
}
const footprint = (): PcbFootprint => ({ width: 20, height: 10, name: 'Test_Board', provenance, pads: [{ number: '1', pinId: 'GND', at: [-5, 0], size: [1.7, 1.7], drill: 1, shape: 'circle' }], offboardPins: ['PWM0'] });

describe('manufacturer carrier footprints', () => {
  it('keeps legacy pin positions and marks generic pads unverified', () => {
    const f = resolvedFootprint(module({ width: 20, height: 10 }));
    expect(f.pads.map((pad) => pad.at)).toEqual([[-2.54, 0], [2.54, 0]]);
    expect(f.verified).toBe(false); expect(f.warnings).toHaveLength(1);
  });
  it('separates carrier pads from on-module terminals and allows repeated equipotential pads', () => {
    const original = footprint(); original.pads!.push({ ...original.pads![0], number: '2', at: [5, 0] });
    const f = resolvedFootprint(module(original));
    expect(f.verified).toBe(true); expect(f.pads.map((pad) => pad.pinId)).toEqual(['GND', 'GND']);
    expect(f.offboardPins).toEqual(['PWM0']); f.pads[0].at[0] = 100;
    expect(original.pads![0].at[0]).toBe(-5);
  });
  it('rejects missing, duplicated or ambiguous pin bindings before native export', () => {
    const f = footprint(); f.offboardPins = [];
    expect(() => resolvedFootprint(module(f))).toThrow('PWM0');
    f.offboardPins = ['PWM0', 'GND']; expect(() => resolvedFootprint(module(f))).toThrow('no carrier pad');
    f.offboardPins = ['PWM0']; f.pads!.push({ ...f.pads![0] }); expect(() => resolvedFootprint(module(f))).toThrow('unique');
    f.pads![1].number = '2'; f.pads![1].pinId = 'unknown'; expect(() => resolvedFootprint(module(f))).toThrow('unknown');
  });
  it('never treats absent module pins as permission for unbound physical contacts', () => {
    const missingPins = { ...module(footprint()), pins: undefined };
    expect(() => resolvedFootprint(missingPins)).toThrow('unknown logical pin');
    const mechanical = { ...missingPins, footprint: { width: 20, height: 10, pads: [], holes: [{ id: 'mount', at: [0, 0] as [number, number], diameter: 3.2 }], provenance } };
    expect(resolvedFootprint(mechanical).holes).toEqual([{ id: 'mount', at: [0, 0], diameter: 3.2 }]);
    expect(resolvedFootprint({ ...missingPins, footprint: { width: 20, height: 10 } }).pads).toEqual([]);
  });
  it('rejects unsafe library identifiers and invalid physical geometry', () => {
    const f = footprint(); f.name = '../escape'; expect(() => resolvedFootprint(module(f))).toThrow('slug');
    f.name = 'Good'; f.pads![0].drill = 2; expect(() => resolvedFootprint(module(f))).toThrow('surround');
    f.pads![0].drill = 1; f.pads![0].at[0] = NaN; expect(() => resolvedFootprint(module(f))).toThrow('finite');
    f.pads![0].at[0] = 0; f.models = [{ assetId: '../file.step', offset: [0, 0, 0], rotation: [0, 0, 0] }]; expect(() => resolvedFootprint(module(f))).toThrow('asset ID');
  });
  it('normalizes JSON without dropping geometry, source, model transforms or module-only terminals', () => {
    const f = footprint(); f.holes = [{ id: 'H1', at: [8, 3], diameter: 2.2 }]; f.models = [{ assetId: 'vendor-model-v1', offset: [0, 0, 12], rotation: [0, 0, 90] }]; f.assembly = ['Fit the header on the underside.'];
    expect(normalizePcbFootprint(JSON.parse(JSON.stringify(f)), module().pins)).toEqual(f);
    expect(normalizePcbFootprint({ width: 20, height: 10 }, module().pins)).toEqual({ width: 20, height: 10 });
  });
  it('rejects malformed JSON fields, missing model IDs and oversized input at the file/MCP boundary', () => {
    for (const key of ['pads', 'holes', 'courtyard', 'models', 'offboardPins', 'assembly', 'provenance', 'name']) expect(() => normalizePcbFootprint({ ...footprint(), [key]: null }, module().pins)).toThrow();
    expect(() => normalizePcbFootprint({ ...footprint(), extra: 1 })).toThrow('unsupported');
    expect(() => normalizePcbFootprint({ ...footprint(), models: [{ offset: [0, 0, 0], rotation: [0, 0, 0] }] })).toThrow('asset ID');
    expect(() => normalizePcbFootprint({ ...footprint(), pads: Array(2049).fill(footprint().pads![0]) })).toThrow('bounded');
    expect(() => normalizePcbFootprint({ ...footprint(), provenance: { ...provenance, url: 'file:///C:/secret' } })).toThrow('HTTPS');
  });
});
