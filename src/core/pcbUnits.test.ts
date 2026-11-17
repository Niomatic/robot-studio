import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { boardLayout } from './boards';
import { boardCircuit, routeRequest } from './boardCircuit';
import { pcbConfiguration, pcbPhysicalConfiguration } from './pcbConfiguration';
import { pcbRoutingSource } from './pcbRoutingSource';
import { currentPcbZoneFill, pcbZoneFillSource } from './pcbZones';
import { formatPcbLength, formatPcbValue, pcbFromDisplay, pcbInputValue, pcbToDisplay, pcbUnitLabel, pcbUnits, PCB_UNITS } from './pcbUnits';
import { createProject, normalizeProject } from './project';
import { packProject, unpackProject } from './package';
import type { ModuleDef } from './types';

const def: ModuleDef = { id: 'test.units', name: 'Header', domain: 'electronic', specs: {}, category: 'connector', geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
const lookup = () => def;
function fixture() {
  const project = createProject('Board units');
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: def.id, boardId: 'PCB1', position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] }));
  project.nets = [{ id: 'N1', name: 'Signal', nodes: project.parts.map((part) => ({ partId: part.id, pinId: '1' })) }];
  project.pcb.placements = { J1: { x: 10.123456789, y: 10, rotation: 0, side: 'top' }, J2: { x: 30, y: 10, rotation: 0, side: 'top' } };
  return project;
}

it('converts standard lengths and areas reversibly without rounding the physical value', () => {
  expect(pcbUnits({})).toBe('mm'); expect(pcbToDisplay(25.4, 'in')).toBe(1); expect(pcbToDisplay(25.4, 'mil')).toBe(1000);
  expect(pcbFromDisplay(10, 'mil')).toBe(.254); expect(pcbToDisplay(25.4 ** 2, 'in', 2)).toBe(1);
  for (const units of PCB_UNITS) for (const value of [-100000, -.000001, 0, .035, 1.234567891234, 100000]) for (const dimension of [1, 2] as const) {
    expect(pcbFromDisplay(pcbToDisplay(value, units, dimension), units, dimension)).toBeCloseTo(value, 9);
    expect(pcbFromDisplay(Number(pcbInputValue(value, units, dimension)), units, dimension)).toBeCloseTo(value, 6);
  }
  expect(pcbUnitLabel('mil', 2)).toBe('mil²'); expect(formatPcbLength(.254, 'mil')).toBe('10 mil');
  expect(formatPcbValue(.0254, 'in')).toBe('0.001'); expect(formatPcbValue(-.0000001, 'mm')).toBe('0');
  expect(pcbInputValue(NaN, 'in')).toBe(''); expect(formatPcbValue(Infinity, 'mil')).toBe('—'); expect(formatPcbLength(NaN, 'mm')).toBe('—');
  expect(pcbInputValue(160, 'mil')).toBe('6299.212598'); expect(pcbInputValue(1.2, 'mil')).toBe('47.244094');
  expect(pcbInputValue(.4, 'in')).toBe('0.015748031'); expect(pcbInputValue(.123456789, 'mm')).toBe('0.123457');
});

it('changes only the selected board preference with CAS and package/reopen preservation', () => {
  const original = fixture();
  let project = applyCommand(original, { type: 'board.create', name: 'Remote' }, lookup).project;
  const secondary = project.boards![1].id;
  project = applyCommand(project, { type: 'pcb.configure', boardId: secondary, configuration: { units: 'in' }, expected: { units: 'mm' } }, lookup).project;
  project = applyCommand(project, { type: 'pcb.configure', configuration: { units: 'mil' }, expected: { units: 'mm' } }, lookup).project;
  expect(original.pcb.units).toBeUndefined(); expect(project.pcb.placements).toEqual(original.pcb.placements);
  expect(pcbConfiguration(boardLayout(project, secondary)).units).toBe('in');
  const packed = packProject({ project, library: [def], generator: 'units-test' });
  const reopened = normalizeProject(unpackProject(packed.manifest, (path) => packed.texts[path]).project);
  expect(pcbUnits(reopened.pcb)).toBe('mil'); expect(pcbUnits(boardLayout(reopened, secondary))).toBe('in');
  expect(() => applyCommand(project, { type: 'pcb.configure', configuration: { units: 'mm' }, expected: { units: 'mm' } }, lookup)).toThrow(/changed since/);
  for (const units of ['cm', '', null, 1]) {
    expect(() => applyCommand(original, { type: 'pcb.configure', configuration: { units } as never }, lookup)).toThrow(/units/);
    expect(() => normalizeProject({ ...original, pcb: { ...original.pcb, units } })).toThrow(/units/);
  }
});

it('preserves legacy source bytes and current or stale fill identity across display-unit changes', () => {
  const project = fixture(), before = structuredClone(project.pcb);
  const { units: _units, ...legacyConfiguration } = pcbConfiguration(project.pcb);
  // The stack worked out for an old board stays out of its identity: the four fields it always had (brief 156).
  const { copperLayers, thickness, copperThickness, solderMaskColor } = legacyConfiguration.stackup;
  expect(JSON.stringify(pcbPhysicalConfiguration(project.pcb))).toBe(JSON.stringify({ ...legacyConfiguration, stackup: { copperLayers, thickness, copperThickness, solderMaskColor } }));
  const route = pcbRoutingSource(project, lookup, 'N1'), fillSource = pcbZoneFillSource(project, lookup), circuit = boardCircuit(project, lookup), request = routeRequest(project, lookup);
  // Empty synthetic cache verifies source identity only, not native filling.
  project.pcb.zoneFill = { source: fillSource, engine: 'kicad', version: '10.0.8', zones: [] };
  const changed = applyCommand(project, { type: 'pcb.configure', configuration: { units: 'in' } }, lookup).project;
  expect(pcbRoutingSource(changed, lookup, 'N1')).toBe(route); expect(pcbZoneFillSource(changed, lookup)).toBe(fillSource);
  expect(currentPcbZoneFill(changed, lookup)).toEqual(project.pcb.zoneFill);
  expect(boardCircuit(changed, lookup)).toEqual(circuit); expect(routeRequest(changed, lookup)).toEqual(request);
  expect(changed.pcb.placements).toEqual(before.placements);
  changed.pcb.zoneFill!.source = 'stale';
  const stale = applyCommand(changed, { type: 'pcb.configure', configuration: { units: 'mm' } }, lookup).project;
  expect(stale.pcb.zoneFill!.source).toBe('stale'); expect(currentPcbZoneFill(stale, lookup)).toBeNull();
});
