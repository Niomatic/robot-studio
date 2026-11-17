import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { boardLayout } from './boards';
import { pcbConfiguration } from './pcbConfiguration';
import { pcbViewState } from './pcbView';
import { pcbRoutingSource } from './pcbRoutingSource';
import { createProject, normalizeProject } from './project';
import { packProject, unpackProject } from './package';
import type { ModuleDef } from './types';

const module: ModuleDef = { id: 'test.conn', name: 'Test header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
function fixture() {
  const project = createProject('PCB configuration');
  project.parts = ['J1', 'J2'].map((id) => ({ id, moduleId: module.id, name: id, position: [7, 8, 9], rotation: [1, 2, 3] }));
  project.nets = [{ id: 'N1', name: 'SIGNAL', nodes: project.parts.map((part) => ({ partId: part.id, pinId: '1' })) }];
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 0, side: 'top' }, J2: { x: 30, y: 10, rotation: 0, side: 'top' } };
  return project;
}
const lookup = () => module;

describe('canonical PCB configuration', () => {
  it('persists board-local differential rules and targets with guarded replacement', () => {
    const original = fixture();
    original.parts.push(...['J3', 'J4'].map((id) => ({ ...original.parts[0], id, name: id, boardId: 'PCB1' })));
    original.nets.push({ id: 'N2', name: 'SIGNAL_N', nodes: ['J3', 'J4'].map((partId) => ({ partId, pinId: '1' })) });
    const routing = { pairs: [{ id: 'DP1', name: 'Data', positiveNetId: 'N1', negativeNetId: 'N2', width: .25, gap: .2, viaGap: .3 }], lengthTargets: [{ netId: 'N1', target: 40, tolerance: .1 }], pairTargets: [{ pairId: 'DP1', length: { target: 40, tolerance: .2 }, skew: { target: 0, tolerance: .05 } }] };
    const configured = applyCommand(original, { type: 'pcb.configure', configuration: { routing }, expected: { routing: null } }, lookup).project;
    expect(normalizeProject(JSON.parse(JSON.stringify(configured))).pcb.routing).toEqual(routing);
    const pkg = packProject({ project: configured, library: [module], generator: 'routing-test' });
    expect(normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project).pcb.routing).toEqual(routing);
    const next = applyCommand(configured, { type: 'pcb.configure', configuration: { routing: { ...routing, lengthTargets: [] } }, expected: { routing } }, lookup).project;
    expect(() => applyCommand(next, { type: 'pcb.configure', configuration: { routing: null }, expected: { routing } }, lookup)).toThrow(/changed since/);
    expect(applyCommand(next, { type: 'pcb.configure', configuration: { routing: null }, expected: { routing: next.pcb.routing! } }, lookup).project.pcb.routing).toBeUndefined();
    expect(() => applyCommand(original, { type: 'pcb.configure', configuration: { routing: { ...routing, pairs: [{ ...routing.pairs[0], negativeNetId: 'missing' }] } } }, lookup)).toThrow(/outside this board/);
    expect(original.pcb.routing).toBeUndefined();
    const removed = applyCommand(configured, { type: 'net.remove', net: 'N2' }, lookup).project;
    expect(removed.pcb.routing).toEqual({ pairs: [], pairTargets: [], lengthTargets: routing.lengthTargets });
    const custom = structuredClone(configured); custom.customModules = [module];
    const edited = applyCommand(custom, { type: 'module.define', module: { ...module, pins: [], geometry: { primitives: [{ shape: { type: 'box', size: [1, 1, 1] } }] } } }, () => undefined).project;
    expect(edited.pcb.routing).toEqual({ pairs: [], pairTargets: [], lengthTargets: [] });
  });
  it('keeps legacy defaults implicit, resolves detached values and retains new settings through reopen', () => {
    const p = fixture(), before = structuredClone(p), defaults = pcbConfiguration(p.pcb);
    expect(defaults.stackup).toMatchObject({ copperLayers: 2, thickness: 1.6, copperThickness: 0.035, solderMaskColor: 'green' });
    expect(defaults.stackup.stack.dielectrics).toEqual([{ thickness: 1.53, kind: 'core', material: 'FR4', epsilon: 4.5, lossTangent: .02 }]);
    defaults.rules.clearance = 4; defaults.copperLayers.push('inner1'); defaults.holes.push({ id: 'H1', at: [5, 5], diameter: 3.2 });
    expect(p).toEqual(before);
    const configured = applyCommand(p, { type: 'pcb.configure', configuration: { stackup: { copperLayers: 6, thickness: 1.2, solderMaskColor: 'blue' }, rules: { clearance: 0.3 }, holes: [{ id: 'H1', at: [5, 5], diameter: 3.2 }] } }, lookup).project;
    const traced = applyCommand(configured, { type: 'pcb.trace.add', net: 'N1', layer: 'inner4', points: [[10, 10], [30, 10]] }, lookup).project;
    expect(pcbConfiguration(normalizeProject(JSON.parse(JSON.stringify(traced))).pcb)).toEqual(pcbConfiguration(traced.pcb));
    expect(traced.pcb.traces[0].layer).toBe('inner4');
    expect(traced.parts).toEqual(before.parts); expect(traced.nets).toEqual(before.nets);
    expect(traced.pcb.placements).toEqual(before.pcb.placements);
  });

  it('rejects removed or unknown copper layers atomically instead of flattening or deleting traces', () => {
    let p = applyCommand(fixture(), { type: 'pcb.configure', configuration: { stackup: { copperLayers: 4 } } }, lookup).project;
    p = applyCommand(p, { type: 'pcb.trace.add', net: 'N1', layer: 'inner2', points: [[10, 10], [30, 10]] }, lookup).project;
    const before = structuredClone(p);
    expect(() => applyCommand(p, { type: 'pcb.configure', configuration: { stackup: { copperLayers: 2 } } }, lookup)).toThrow(/removed|disabled/);
    expect(() => applyCommand(p, { type: 'pcb.trace.add', net: 'N1', layer: 'inner4', points: [[10, 10], [30, 10]] }, lookup)).toThrow(/not enabled/);
    expect(() => applyCommand(p, { type: 'pcb.route.set', traces: [{ net: 'N1', layer: 'garbage' as never, width: 0.25, points: [[10, 10], [30, 10]] }], vias: [] }, lookup)).toThrow(/not enabled/);
    expect(p).toEqual(before);
    const malformed = structuredClone(p); malformed.pcb.placements.J1.x = 1e308;
    expect(() => normalizeProject(malformed)).toThrow(/invalid PCB/);
  });

  it('preserves unrelated concurrent settings and rejects an edited-field conflict', () => {
    const p = applyCommand(fixture(), { type: 'pcb.configure', configuration: { stackup: { solderMaskColor: 'red' } } }, lookup).project;
    const next = applyCommand(p, { type: 'pcb.configure', projectId: p.id, configuration: { rules: { clearance: 0.3 } }, expected: { rules: { clearance: 0.2 } } }, lookup).project;
    expect(pcbConfiguration(next.pcb).stackup.solderMaskColor).toBe('red');
    expect(() => applyCommand(next, { type: 'pcb.configure', configuration: { rules: { clearance: 0.4 } }, expected: { rules: { clearance: 0.2 } } }, lookup)).toThrow(/changed since/);
    expect(() => applyCommand(next, { type: 'pcb.configure', projectId: 'other', configuration: { width: 50 } }, lookup)).toThrow(/project changed/);
    expect(() => applyCommand(next, { type: 'pcb.configure', configuration: { width: 50 }, expected: { height: 80 } }, lookup)).toThrow(/must also be edited/);
    const drilled = applyCommand(next, { type: 'pcb.configure', configuration: { holes: [{ id: 'H1', at: [5, 5], diameter: 3.2 }] } }, lookup).project;
    expect(applyCommand(drilled, { type: 'pcb.configure', configuration: { holes: [] }, expected: { holes: [{ at: [5, 5], diameter: 3.2, id: 'H1' }] } }, lookup).project.pcb.holes).toEqual([]);
  });

  it('round-trips independent engineering assumptions and protects a concurrent profile replacement', () => {
    const engineering = { temperatureRise: 20, ambient: 40, minCopper: .06, minPlating: .02, widthTolerance: .2, drillTolerance: .1, currents: [{ netId: 'N1', current: 1 }], notes: ['Bench qualification pending'], sources: ['https://docs.kicad.org/10.0/en/pcb_calculator/pcb_calculator.html'] };
    const original = fixture();
    let p = applyCommand(original, { type: 'pcb.configure', configuration: { engineering }, expected: { engineering: null } }, lookup).project;
    engineering.notes[0] = 'changed caller';
    expect(p.pcb.engineering!.notes).toEqual(['Bench qualification pending']);
    p = applyCommand(p, { type: 'board.create', name: 'Other board' }, lookup).project;
    const secondary = p.boards![1].id;
    p = applyCommand(p, { type: 'pcb.configure', boardId: secondary, configuration: { engineering: { ...p.pcb.engineering!, ambient: 25 } } }, lookup).project;
    const reopened = normalizeProject(JSON.parse(JSON.stringify(p)));
    expect(reopened.pcb.engineering!.ambient).toBe(40);
    expect(boardLayout(reopened, secondary).engineering!.ambient).toBe(25);
    const snapshot = structuredClone(reopened.pcb.engineering!);
    const changed = applyCommand(reopened, { type: 'pcb.configure', configuration: { engineering: { ...snapshot, ambient: 30 } }, expected: { engineering: snapshot } }, lookup).project;
    expect(() => applyCommand(changed, { type: 'pcb.configure', configuration: { engineering: null }, expected: { engineering: snapshot } }, lookup)).toThrow(/changed since/);
    expect(applyCommand(changed, { type: 'pcb.configure', configuration: { engineering: null }, expected: { engineering: changed.pcb.engineering! } }, lookup).project.pcb.engineering).toBeUndefined();
    expect(() => normalizeProject({ ...p, pcb: { ...p.pcb, engineering: { ...snapshot, hardwareValidated: true } } })).toThrow(/known fields/);
    expect(original.pcb.engineering).toBeUndefined();
  });

  it('rejects coordinates that overflow rounding without modifying placements or copper', () => {
    const p = fixture(), before = structuredClone(p);
    expect(() => applyCommand(p, { type: 'pcb.place', partId: 'J1', x: 1e308, y: 10 }, lookup)).toThrow(/coordinates/);
    expect(() => applyCommand(p, { type: 'pcb.trace.add', net: 'N1', points: [[1e308, 10], [30, 10]] }, lookup)).toThrow(/points/);
    expect(() => applyCommand(p, { type: 'pcb.via.add', net: 'N1', at: [1e308, 10] }, lookup)).toThrow(/position/);
    expect(() => applyCommand(p, { type: 'pcb.route.set', traces: [{ net: 'N1', layer: 'top', width: 0.25, points: [[1e308, 10], [30, 10]] }], vias: [] }, lookup)).toThrow(/points/);
    expect(p).toEqual(before);
    for (const corrupt of [{ traces: {} }, { vias: null }, { width: 0 }, { placements: [] }]) {
      expect(() => normalizeProject({ ...p, pcb: { ...p.pcb, ...corrupt } })).toThrow(/PCB/);
    }
  });

  it('isolates independent board metadata and guards invalid stack, rules and mounting geometry', () => {
    let p = fixture();
    p = applyCommand(p, { type: 'board.create', name: 'Sensor board' }, lookup).project;
    const primary = structuredClone(p.pcb), id = p.boards![1].id;
    p = applyCommand(p, { type: 'pcb.configure', boardId: id, configuration: { stackup: { copperLayers: 4 }, holes: [{ id: 'H1', at: [4, 4], diameter: 3 }] } }, lookup).project;
    expect(p.pcb).toEqual(primary);
    expect(boardLayout(normalizeProject(JSON.parse(JSON.stringify(p))), id).stackup?.copperLayers).toBe(4);
    const invalid = [
      { stackup: { copperLayers: 6 as const, thickness: 0.4, copperThickness: 0.1 } },
      { rules: { viaDrill: 0.8, viaDiameter: 0.9 } },
      { holes: [{ id: 'H1', at: [1, 1] as [number, number], diameter: 3 }] },
      { holes: [{ id: 'H1', at: [4, 4] as [number, number], diameter: 3 }, { id: 'H2', at: [5, 4] as [number, number], diameter: 3 }] },
    ];
    for (const configuration of invalid) expect(() => applyCommand(p, { type: 'pcb.configure', boardId: id, configuration }, lookup)).toThrow();
    expect(() => applyCommand(p, { type: 'pcb.configure', boardId: id, configuration: { stackup: { unknown: 1 } } as never }, lookup)).toThrow(/unsupported/);
  });

  it('shares meaningful PCB view preferences, clips a layer after board switch and never mutates engineering data', () => {
    let p = fixture();
    p = applyCommand(p, { type: 'pcb.configure', configuration: { stackup: { copperLayers: 6 } } }, lookup).project;
    const before = structuredClone(p);
    const view = pcbViewState(p, undefined, { mode: '3d', activeLayer: 'inner4', hiddenLayers: ['bottom'], xray: true });
    expect(view).toMatchObject({ mode: '3d', activeLayer: 'inner4', xray: true });
    const legacy = fixture();
    expect(pcbViewState(legacy, view).activeLayer).toBe('top');
    expect(() => pcbViewState(legacy, undefined, { activeLayer: 'inner4' })).toThrow(/not enabled/);
    expect(() => pcbViewState(legacy, undefined, { showCopper: 'yes' } as never)).toThrow(/boolean/);
    expect(p).toEqual(before);
  });

  it('commits a multilayer path atomically, allowing other new copper but rejecting changed endpoints or rules', () => {
    const p = applyCommand(fixture(), { type: 'pcb.configure', configuration: { stackup: { copperLayers: 4 } } }, lookup).project;
    const expectedSource = pcbRoutingSource(p, lookup, 'N1');
    const command = { type: 'pcb.path.add' as const, projectId: p.id, net: 'N1', width: 0.3, expectedSource, stretches: [{ layer: 'top' as const, points: [[10, 10], [20, 10]] as [number, number][] }, { layer: 'inner1' as const, points: [[20, 10], [30, 10]] as [number, number][] }] };
    const copper = applyCommand(p, { type: 'pcb.trace.add', net: 'N1', points: [[10, 10], [12, 10]] }, lookup).project;
    expect(applyCommand(copper, command, lookup).project.pcb).toMatchObject({ traces: [{ id: 'TR1' }, { id: 'TR2', layer: 'top' }, { id: 'TR3', layer: 'inner1' }], vias: [{ id: 'VI1', at: [20, 10] }] });
    const physicalOnly = structuredClone(p); physicalOnly.parts[0].position[0] += 20;
    expect(() => applyCommand(physicalOnly, command, lookup)).not.toThrow();
    const moved = applyCommand(p, { type: 'pcb.place', partId: 'J2', x: 31, y: 10 }, lookup).project;
    expect(() => applyCommand(moved, command, lookup)).toThrow(/source changed/);
    const changed = applyCommand(p, { type: 'pcb.configure', configuration: { rules: { clearance: 0.3 } } }, lookup).project;
    expect(() => applyCommand(changed, command, lookup)).toThrow(/source changed/);
    const before = structuredClone(p);
    expect(() => applyCommand(p, { ...command, stretches: [command.stretches[0], { ...command.stretches[1], points: [[21, 10], [30, 10]] }] }, lookup)).toThrow(/via position/);
    expect(p).toEqual(before);
  });

  it('protects footprint and copper selections from concurrent moves and reused routing IDs', () => {
    const p = fixture(), placement = structuredClone(p.pcb.placements.J1);
    const moved = applyCommand(p, { type: 'pcb.place', partId: 'J1', x: 11, y: 10 }, lookup).project;
    expect(() => applyCommand(moved, { type: 'pcb.place', partId: 'J1', x: 12, y: 10, expected: placement }, lookup)).toThrow(/moved/);
    expect(() => applyCommand(moved, { type: 'pcb.unplace', partId: 'J1', expected: placement }, lookup)).toThrow(/moved/);
    const traced = applyCommand(p, { type: 'pcb.trace.add', net: 'N1', points: [[10, 10], [30, 10]] }, lookup).project;
    const expected = { TR1: structuredClone(traced.pcb.traces[0]) };
    const replaced = applyCommand(traced, { type: 'pcb.route.set', traces: [{ net: 'N1', layer: 'top', width: 0.4, points: [[10, 10], [20, 20], [30, 10]] }], vias: [] }, lookup).project;
    expect(() => applyCommand(replaced, { type: 'pcb.trace.remove', ids: ['TR1'], expected }, lookup)).toThrow(/changed/);
    expect(applyCommand(traced, { type: 'pcb.trace.remove', ids: ['TR1'], expected }, lookup).project.pcb.traces).toEqual([]);
  });
});
