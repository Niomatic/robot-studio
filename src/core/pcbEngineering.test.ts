import { describe, expect, it } from 'vitest';
import { ipc2221Current, ipc2221RequiredArea, pcbEngineeringReport } from './pcbEngineering';
import type { PcbEngineeringSpec } from './pcbEngineeringSpec';
import { createProject } from './project';
import { h1PcbEngineering } from './samples/hexapod/pcbEngineering';
import type { ModuleDef } from './types';

const spec = (): PcbEngineeringSpec => ({ temperatureRise: 20, ambient: 40, minCopper: .06, minPlating: .02, widthTolerance: .2, drillTolerance: .1, currents: [{ netId: 'N1', current: 3.6 }], notes: [], sources: [] });
function fixture() {
  const project = createProject(), def: ModuleDef = { id: 'header', name: 'Header', category: 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'GND', name: 'GND', kind: 'ground' }], footprint: { width: 5, height: 5, pads: [{ number: '1', pinId: 'GND', at: [0, 0], size: [1.8, 1.8], drill: 1.02, shape: 'circle' }] } };
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'GND', nodes: project.parts.map((part) => ({ partId: part.id, pinId: 'GND' })) }];
  project.pcb.stackup = { copperLayers: 2, thickness: 1.6, copperThickness: .07 };
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 0, side: 'top' }, J2: { x: 30, y: 10, rotation: 0, side: 'top' } };
  project.pcb.traces = [{ id: 'wide', netId: 'N1', layer: 'top', width: 1.5, points: [[10, 10], [20, 10], [30, 10]] }];
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [20, 10], drill: 1.2, diameter: 1.9 }];
  return { project, def, lookup: () => def };
}

describe('actual copper engineering evidence', () => {
  it('matches KiCad’s published 1 A / 10 °C / 35 µm example independently of H1 defaults', () => {
    expect(ipc2221RequiredArea(1, 10) / .035).toBeCloseTo(.300387, 6);
    expect(ipc2221RequiredArea(1, 10, true) / .035).toBeCloseTo(.781437, 6);
    expect(ipc2221Current(.300387 * .035, 10)).toBeCloseTo(1, 5);
  });
  it('checks actual lengths, widths, via holes and every physical pad with full rail current', () => {
    const f = fixture(), report = pcbEngineeringReport(f.project, f.lookup, spec());
    expect(report.ok).toBe(true); expect(report.hardwareValidated).toBe(false);
    expect(report.checks).toHaveLength(4); expect(report.checks.every((check) => check.current === 3.6)).toBe(true);
    const trace = report.checks.find((check) => check.kind === 'trace')!;
    expect(trace.effectiveWidth).toBeCloseTo(1.2); expect(trace.area).toBeCloseTo(.072); expect(trace.length).toBe(20);
    expect(trace.resistance).toBeCloseTo(1.72e-8 * .02 / (.072e-6));
    expect(trace.voltageDrop).toBeCloseTo(trace.resistance! * 3.6);
    expect(trace.powerLoss).toBeCloseTo(trace.resistance! * 3.6 ** 2);
    const pad = report.checks.find((check) => check.id === 'J1.1')!;
    expect(pad.effectiveDrill).toBeCloseTo(.92); expect(pad.area).toBeCloseTo(Math.PI * .94 * .02);
    expect(report.checks.find((check) => check.id === 'V1')!.effectiveDrill).toBeCloseTo(1.1);
  });
  it('rejects an actual narrow neck even when the nominal route rule remains wide', () => {
    const f = fixture(); f.project.pcb.rules = { powerWidth: 1.5 };
    f.project.pcb.traces.push({ id: 'neck', netId: 'N1', layer: 'bottom', width: .25, points: [[20, 10], [21, 10]] });
    const report = pcbEngineeringReport(f.project, f.lookup, spec());
    expect(report.ok).toBe(false);
    expect(report.issues).toContainEqual(expect.objectContaining({ code: 'current-capacity', kind: 'trace', id: 'neck' }));
    const neck = report.checks.find((check) => check.id === 'neck')!;
    expect(neck.estimatedRise).toBeGreaterThan(20); expect(neck.estimatedCopperTemperature).toBeCloseTo(40 + neck.estimatedRise!);
    expect(report.checks.find((check) => check.id === 'wide')!.status).toBe('pass');
  });
  it('identifies exact undersized barrels and stricter rise/load limits without current-sharing credit', () => {
    const f = fixture(); f.project.pcb.vias[0].drill = .4;
    const report = pcbEngineeringReport(f.project, f.lookup, spec());
    expect(report.issues).toContainEqual(expect.objectContaining({ id: 'V1', code: 'current-capacity' }));
    const cooler = { ...spec(), temperatureRise: 10 };
    expect(pcbEngineeringReport(f.project, f.lookup, cooler).checks.find((check) => check.id === 'J1.1')!.status).toBe('fail');
    expect(pcbEngineeringReport(f.project, f.lookup, { ...spec(), currents: [{ netId: 'N1', current: 20 }] }).checks.find((check) => check.id === 'wide')!.status).toBe('fail');
  });
  it('uses internal-layer coefficients and leaves undeclared currents visibly unrated', () => {
    const f = fixture(); f.project.pcb.stackup!.copperLayers = 4; f.project.pcb.traces[0].layer = 'inner1';
    expect(pcbEngineeringReport(f.project, f.lookup, spec()).checks[0].capacity).toBeCloseTo(ipc2221Current(.072, 20, true));
    const unrated = pcbEngineeringReport(f.project, f.lookup, { ...spec(), currents: [] });
    expect(unrated.checks.every((check) => check.status === 'unrated' && check.current === null)).toBe(true);
    expect(unrated.issues).toContainEqual(expect.objectContaining({ code: 'undeclared-currents', severity: 'warning' }));
    expect(unrated.ok).toBe(false);
    expect(unrated.issues).toContainEqual(expect.objectContaining({ code: 'missing-supply-current', netId: 'N1' }));
  });
  it('fails closed for impossible assumptions, missing budgets/geometry and annular loss', () => {
    const f = fixture();
    expect(pcbEngineeringReport(f.project, f.lookup, { ...spec(), minCopper: .08 }).issues).toContainEqual(expect.objectContaining({ code: 'copper-assumption' }));
    expect(pcbEngineeringReport(f.project, f.lookup, { ...spec(), currents: [{ netId: 'absent', current: 1 }] }).ok).toBe(false);
    f.project.pcb.vias[0].drill = .05;
    expect(pcbEngineeringReport(f.project, f.lookup, spec()).issues).toContainEqual(expect.objectContaining({ code: 'invalid-geometry', id: 'V1' }));
    f.project.pcb.vias[0].drill = 1.5;
    expect(pcbEngineeringReport(f.project, f.lookup, spec()).issues).toContainEqual(expect.objectContaining({ code: 'annular-ring', id: 'V1' }));
  });
  it('maps H1 budgets to actual net IDs and records physical acceptance independently of native readiness', () => {
    const f = fixture(); f.project.nets = ['+5V', 'GND', 'VBAT', '+3V3'].map((name, i) => ({ id: 'rail' + i, name, nodes: [] }));
    const h1 = h1PcbEngineering(f.project);
    expect(h1.currents).toEqual([{ netId: 'rail0', current: 3.5 }, { netId: 'rail1', current: 3.6 }, { netId: 'rail2', current: 3.5 }, { netId: 'rail3', current: .05 }]);
    expect(h1.temperatureRise).toBe(20); expect(h1.ambient).toBe(40);
    expect(h1.notes.join(' ')).toContain('never outside 4.75–5.25 V');
    expect(h1.notes.join(' ')).toContain('native DRC/export readiness');
    f.project.nets.pop(); expect(() => h1PcbEngineering(f.project)).toThrow('+3V3');
  });
});
