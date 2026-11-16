import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { boardCircuit, routeRequest } from './boardCircuit';
import { pcbConfiguration } from './pcbConfiguration';
import { pcbNetClearance, pcbNetRules } from './pcbNetRules';
import { createProject, makeLookup } from './project';
import { pcbRoutingSource } from './pcbRoutingSource';
import type { Project } from './types';

function fixture(): Project {
  const project = createProject('Net rule fixture');
  project.customModules = [{ id: 'test.rules', name: 'Header', category: 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 2] } }] }, pins: [{ id: 'S', name: 'Signal', kind: 'passive', pos: [0, 0] }, { id: 'P', name: 'Power', kind: 'power_in', pos: [0, 2.54] }], footprint: { width: 5, height: 5 } }];
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: 'test.rules', boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = ['S', 'P'].map((id) => ({ id, name: id, nodes: project.parts.map((part) => ({ partId: part.id, pinId: id })) }));
  project.pcb.placements = { J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' } };
  return project;
}
const lookup = (project: Project) => makeLookup(project, () => undefined);
function assigned(): Project {
  const project = fixture(); project.pcb.netClasses = { classes: [{ id: 'Logic', name: 'Logic', minWidth: .2, trackWidth: .35, maxWidth: .6, clearance: .45, viaDrill: .4, viaDiameter: .6 }], assignments: [{ netId: 'S', classId: 'Logic' }] }; return project;
}

it('preserves unassigned signal/power defaults and legacy request identity without optional class fields', () => {
  const project = fixture(), lib = lookup(project);
  expect(pcbNetRules(project, lib, 'S')).toEqual({ trackWidth: .25, minWidth: .25, maxWidth: 10, clearance: .2, viaDrill: .4, viaDiameter: .8 });
  expect(pcbNetRules(project, lib, 'P').trackWidth).toBe(.6);
  expect(routeRequest(project, lib).nets).toEqual([{ name: 'S', width: .25, nodes: ['J1.S', 'J2.S'] }, { name: 'P', width: .6, nodes: ['J1.P', 'J2.P'] }]);
  expect(Object.hasOwn(routeRequest(project, lib), 'singlePadNets')).toBe(false);
  expect(Object.hasOwn(pcbConfiguration(project.pcb), 'netClasses')).toBe(false);
  expect(applyCommand(project, { type: 'pcb.trace.add', net: 'S', points: [[10, 20], [40, 20]] }, lib).project.pcb.traces[0].width).toBe(.5);
});

it('resolves explicit classes and contact clearances independently of net names and supply pin inference', () => {
  const project = assigned(), lib = lookup(project);
  expect(pcbNetRules(project, lib, 'S')).toEqual({ classId: 'Logic', trackWidth: .35, minWidth: .2, maxWidth: .6, clearance: .45, viaDrill: .4, viaDiameter: .6 });
  expect(pcbNetClearance(project, lib, 'S', 'P')).toBe(.45); expect(pcbNetClearance(project, lib, 'P', 'S')).toBe(.45);
  expect(pcbNetClearance(project, lib, 'P', null)).toBe(.2);
  project.pcb.netClasses!.assignments.push({ netId: 'P', classId: 'Logic' });
  expect(pcbNetRules(project, lib, 'P').trackWidth).toBe(.35);
  expect(() => pcbNetRules(project, lib, 'missing')).toThrow(/not on this board/);
  delete project.pcb.netClasses!.classes[0].viaDrill; delete project.pcb.netClasses!.classes[0].viaDiameter;
  expect(pcbNetRules(project, lib, 'S')).toMatchObject({ viaDrill: .4, viaDiameter: .8 });
});

it('exports preferred widths and assigned per-net bounds while lowering only physical shared checker floors', () => {
  const project = assigned();
  project.pcb.netClasses!.classes.push({ id: 'Fine', name: 'Fine', minWidth: .1, trackWidth: .15, maxWidth: .3, clearance: .1, viaDrill: .2, viaDiameter: .4 });
  const lib = lookup(project), request = routeRequest(project, lib), circuit = boardCircuit(project, lib), board = circuit.find((item) => item.type === 'pcb_board');
  expect(request.nets[0]).toMatchObject({ width: .35, minWidth: .2, maxWidth: .6, clearance: .45, viaDrill: .4, viaDiameter: .6 });
  expect(request.nets[1]).toEqual({ name: 'P', width: .6, nodes: ['J1.P', 'J2.P'] });
  expect(circuit.find((item) => item.type === 'source_net' && item.name === 'S')?.trace_width).toBe(.35);
  expect(board).toMatchObject({ min_trace_width: .1, min_trace_to_pad_edge_clearance: .1, min_pad_edge_to_pad_edge_clearance: .1, min_via_hole_diameter: .2, min_via_pad_diameter: .4, min_board_edge_clearance: .5 });
});

it('retains an explicitly classified single-pad foreign net for planning without counting it as routable', () => {
  const project = assigned();
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Other', pcb: { width: 100, height: 80, placements: {}, traces: [], vias: [] } }];
  project.parts.push({ ...project.parts[0], id: 'J3', name: 'Remote', boardId: 'PCB2' });
  project.nets[0].nodes = [{ partId: 'J1', pinId: 'S' }, { partId: 'J3', pinId: 'S' }];
  const request = routeRequest(project, lookup(project), 'PCB1');
  expect(request.nets.map((net) => net.name)).toEqual(['P']);
  expect(request.singlePadNets).toEqual([{ name: 'S', nodes: ['J1.S'], width: .35, minWidth: .2, maxWidth: .6, clearance: .45, viaDrill: .4, viaDiameter: .6 }]);
  project.pcb.netClasses!.classes[0].clearance = .2;
  expect(Object.hasOwn(routeRequest(project, lookup(project), 'PCB1'), 'singlePadNets')).toBe(false);
  project.pcb.netClasses!.classes[0].clearance = .1;
  expect(routeRequest(project, lookup(project), 'PCB1').singlePadNets![0].clearance).toBe(.1);
  project.pcb.netClasses!.assignments = [];
  expect(Object.hasOwn(routeRequest(project, lookup(project), 'PCB1'), 'singlePadNets')).toBe(false);
});

it('uses class defaults for new paths and vias and rejects new copper outside assigned bounds atomically', () => {
  const project = assigned(), lib = lookup(project), before = structuredClone(project);
  const valid = applyCommand(project, { type: 'pcb.trace.add', net: 'S', width: .25, points: [[10, 20], [40, 20]] }, lib).project;
  expect(valid.pcb.traces[0].width).toBe(.25);
  for (const width of [.19, .61]) expect(() => applyCommand(project, { type: 'pcb.trace.add', net: 'S', width, points: [[10, 20], [40, 20]] }, lib)).toThrow(/net class requires/);
  expect(() => applyCommand(project, { type: 'pcb.via.add', net: 'S', at: [25, 20], drill: .3, diameter: .6 }, lib)).toThrow(/net class requires/);
  const path = applyCommand(project, { type: 'pcb.path.add', net: 'S', stretches: [{ layer: 'top', points: [[10, 20], [25, 20]] }, { layer: 'bottom', points: [[25, 20], [40, 20]] }] }, lib).project;
  expect(path.pcb.traces.map((trace) => trace.width)).toEqual([.35, .35]); expect(path.pcb.vias[0]).toMatchObject({ drill: .4, diameter: .6 });
  expect(project).toEqual(before);
  const replace = applyCommand(project, { type: 'pcb.route.set', traces: [{ net: 'S', width: .15, layer: 'top', points: [[10, 20], [40, 20]] }], vias: [{ net: 'S', at: [25, 20], drill: .4, diameter: .6 }] }, lib).project;
  expect(replace.pcb.traces[0].width).toBe(.15); // Whole-board native validation owns unchanged baseline defects.
});

it('invalidates guarded routing source when class limits or membership changes even if preferred width is unchanged', () => {
  const project = assigned(), lib = lookup(project), source = pcbRoutingSource(project, lib, 'S');
  const changed = structuredClone(project); changed.pcb.netClasses!.classes[0].maxWidth = .7;
  expect(pcbRoutingSource(changed, lookup(changed), 'S')).not.toBe(source);
  expect(() => applyCommand(changed, { type: 'pcb.path.add', net: 'S', expectedSource: source, stretches: [{ layer: 'top', points: [[10, 20], [40, 20]] }] }, lookup(changed))).toThrow(/source changed/);
});

it('accepts exact standard annular dimensions without relaxing a meaningful insufficient margin', () => {
  const project = fixture(); project.pcb.rules = { viaDrill: .4, viaDiameter: .6 };
  expect(pcbConfiguration(project.pcb).rules.viaDiameter).toBe(.6);
  expect(applyCommand(project, { type: 'pcb.via.add', net: 'S', at: [25, 20] }, lookup(project)).project.pcb.vias[0].diameter).toBe(.6);
  expect(() => pcbConfiguration({ ...project.pcb, rules: { viaDrill: .4, viaDiameter: .599 } })).toThrow(/larger than/);
});
