import { expect, it } from 'vitest';
import { createProject, normalizeModule } from './project';
import { connectedPcbPads, padTouches, pcbPads, ratsnest } from './pcb';
import { pcbRoutingSource } from './pcbRoutingSource';
import type { ModuleDef, ModuleLookup } from './types';

const lookup: ModuleLookup = () => ({ id: 'header', name: 'Header', category: 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] });
function fixture() {
  const project = createProject();
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: 'header', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'SIGNAL', nodes: project.parts.map((p) => ({ partId: p.id, pinId: '1' })) }];
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  project.pcb.placements = { J1: { x: 10, y: 20, side: 'top', rotation: 0 }, J2: { x: 40, y: 20, side: 'bottom', rotation: 0 } };
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: 0.25, points: [[10, 20], [25, 20]] }, { id: 'T2', netId: 'N1', layer: 'inner1', width: 0.25, points: [[25, 20], [40, 20]] }];
  return project;
}

it('never joins different copper layers at coincident vertices without a through via', () => {
  const project = fixture();
  expect(ratsnest(project, lookup)).toHaveLength(1);
  project.pcb.vias.push({ id: 'V1', netId: 'N1', at: [25, 20], drill: 0.4, diameter: 0.8 });
  expect(ratsnest(project, lookup)).toEqual([]);
});

it('exposes actual pad groups so rerouting cannot trade a lost connection for another one', () => {
  const project = fixture();
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ ...project.parts[0], id, name: id }));
  project.nets[0].nodes = project.parts.map((part) => ({ partId: part.id, pinId: '1' }));
  project.pcb.placements = Object.fromEntries(project.parts.map((part, i) => [part.id, { x: 10 + i * 20, y: 20, side: 'top' as const, rotation: 0 }]));
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[10, 20], [30, 20]] }];
  const before = connectedPcbPads(project, lookup);
  const opens = ratsnest(project, lookup).length;
  expect(before).toEqual([{ netId: 'N1', groups: [['J1.1', 'J2.1'], ['J3.1'], ['J4.1']] }]);
  project.pcb.traces[0].points = [[50, 20], [70, 20]];
  expect(ratsnest(project, lookup)).toHaveLength(opens);
  expect(connectedPcbPads(project, lookup)).toEqual([{ netId: 'N1', groups: [['J1.1'], ['J2.1'], ['J3.1', 'J4.1']] }]);
});

it('connects crossing segments on the same layer and a via at the middle of a segment', () => {
  const project = fixture();
  project.pcb.traces[0].points = [[10, 20], [30, 20]];
  project.pcb.traces[1].points = [[25, 10], [25, 30], [40, 20]];
  expect(ratsnest(project, lookup)).toHaveLength(1);
  project.pcb.vias.push({ id: 'V1', netId: 'N1', at: [25, 20], drill: 0.4, diameter: 0.8 });
  expect(ratsnest(project, lookup)).toEqual([]);
  project.pcb.vias = [];
  project.pcb.traces[1].layer = 'top';
  expect(ratsnest(project, lookup)).toEqual([]);
});

function actualInterface(): ModuleDef {
  return { ...lookup('header')!, geometry: { primitives: [{ shape: { type: 'box', size: [20, 10, 1.6] } }] }, pins: [{ id: 'GND', name: 'GND', kind: 'ground' }, { id: 'PWM', name: 'PWM', kind: 'output' }], footprint: {
    width: 20, height: 10, name: 'Verified_Interface', provenance: { manufacturer: 'Fixture', mpn: 'Test interface', revision: '1', url: 'https://example.com/drawing' },
    pads: [{ number: '1', pinId: 'GND', at: [-5, 2], size: [2.4, 1.8], drill: 1, shape: 'rect' }, { number: '2', pinId: 'GND', at: [5, 2], size: [2.4, 1.8], drill: 1, shape: 'oval' }], offboardPins: ['PWM'],
    holes: [{ id: 'M1', at: [-8, -3], diameter: 2.2 }], models: [{ assetId: 'fixture-model', offset: [0, 0, 11], rotation: [0, 0, 0] }], assembly: ['Fit the module header underneath.'],
  } };
}

it('preserves actual interfaces through JSON normalization and keeps repeated physical pads distinct', () => {
  const def = normalizeModule(JSON.parse(JSON.stringify(actualInterface())), 'project');
  expect(def.footprint).toEqual(actualInterface().footprint);
  const project = fixture(); project.nets[0].nodes = [{ partId: 'J1', pinId: 'GND' }, { partId: 'J2', pinId: 'GND' }];
  project.pcb.placements.J1 = { x: 10, y: 20, rotation: 90, side: 'bottom' };
  const pads = pcbPads(project, () => def);
  expect(pads).toHaveLength(4);
  expect(pads.slice(0, 2).map((pad) => [pad.key, pad.pinId, pad.x, pad.y, pad.drill, pad.shape])).toEqual([
    ['J1.1', 'GND', 8, 15, 1, 'rect'], ['J1.2', 'GND', 8, 25, 1, 'oval'],
  ]);
  expect(pads.every((pad) => pad.netId === 'N1')).toBe(true);
  expect(pads.some((pad) => pad.pinId === 'PWM')).toBe(false);
});

it('rejects a sourced pad with no declared logical pins at the module import boundary', () => {
  const def = actualInterface(); delete def.pins;
  expect(() => normalizeModule(JSON.parse(JSON.stringify(def)), 'project')).toThrow(/unknown logical pin/);
});

it('uses actual rotated rectangular and oval lands for connectivity rather than a fixed diameter', () => {
  const pad = { x: 0, y: 0, rotation: 0, size: [4, 1] as [number, number], shape: 'rect' as const };
  expect(padTouches(pad, [[1.8, .4], [3, .4]], .1)).toBe(true);
  expect(padTouches(pad, [[1.8, .8], [3, .8]], .1)).toBe(false);
  expect(padTouches({ ...pad, shape: 'oval' }, [[1.95, .45], [3, .45]], .05)).toBe(false);
  expect(padTouches({ ...pad, shape: 'oval' }, [[1.7, .1], [3, .1]], .1)).toBe(true);
  expect(padTouches({ ...pad, rotation: 90 }, [[.4, -1.8], [.4, -3]], .1)).toBe(true);
});

it('invalidates a routing source when drill, pad size or module mounting interface changes', () => {
  const project = fixture(), def = actualInterface(), source = () => pcbRoutingSource(project, () => def, 'N1');
  const before = source(); def.footprint!.pads![0].drill = 1.1; expect(source()).not.toBe(before);
  const drilled = source(); def.footprint!.pads![0].size[0] = 2.8; expect(source()).not.toBe(drilled);
  const resized = source(); def.footprint!.holes![0].at[0] += 1; expect(source()).not.toBe(resized);
});
