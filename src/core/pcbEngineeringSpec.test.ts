import { describe, expect, it } from 'vitest';
import { normalizePcbEngineering, type PcbEngineeringSpec } from './pcbEngineeringSpec';

const spec = (): PcbEngineeringSpec => ({ temperatureRise: 10, ambient: 40, minCopper: .06, minPlating: .02, widthTolerance: .2, drillTolerance: .1, currents: [{ netId: 'N1', current: 3.5 }], notes: ['Physical tests required.'], sources: ['https://docs.kicad.org/10.0/en/pcb_calculator/pcb_calculator.html'] });

describe('PCB engineering assumption boundary', () => {
  it('preserves a bounded JSON specification as an independent value', () => {
    const raw = spec(), normalized = normalizePcbEngineering(JSON.parse(JSON.stringify(raw)));
    expect(normalized).toEqual(raw); normalized.currents[0].current = 1;
    expect(raw.currents[0].current).toBe(3.5);
  });
  it('rejects unknown approvals, invalid units/ranges and nonfinite values', () => {
    expect(() => normalizePcbEngineering({ ...spec(), approved: true })).toThrow('known fields');
    for (const [field, value] of [['temperatureRise', 0], ['ambient', NaN], ['minCopper', 60], ['minPlating', 0], ['widthTolerance', 20], ['drillTolerance', -1]] as const) expect(() => normalizePcbEngineering({ ...spec(), [field]: value }), field).toThrow('finite');
  });
  it('canonicalizes object field order for compare-and-set without reordering budget rows', () => {
    const raw = spec(); raw.currents.push({ netId: 'N2', current: .05 });
    const reordered = { ...Object.fromEntries(Object.entries(raw).reverse()), currents: raw.currents.map((item) => ({ current: item.current, netId: item.netId })) };
    expect(JSON.stringify(normalizePcbEngineering(reordered))).toBe(JSON.stringify(normalizePcbEngineering(raw)));
    reordered.currents.reverse();
    expect(normalizePcbEngineering(reordered).currents.map((item) => item.netId)).toEqual(['N2', 'N1']);
  });
  it('rejects duplicated/malformed currents, untrusted sources and oversized lists', () => {
    expect(() => normalizePcbEngineering({ ...spec(), currents: [spec().currents[0], spec().currents[0]] })).toThrow('unique');
    expect(() => normalizePcbEngineering({ ...spec(), currents: [{ netId: 'N1', current: -1 }] })).toThrow('finite');
    expect(() => normalizePcbEngineering({ ...spec(), sources: ['file:///secret'] })).toThrow('HTTPS');
    expect(() => normalizePcbEngineering({ ...spec(), notes: Array(65).fill('note') })).toThrow('at most');
    for (const field of ['currents', 'notes', 'sources']) expect(() => normalizePcbEngineering({ ...spec(), [field]: null })).toThrow('list');
  });
});
