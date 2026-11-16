import { expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { boardLayout } from './boards';
import { createProject, makeLookup, normalizeProject } from './project';
import { currentPcbZoneFill, normalizePcbKeepout, normalizePcbZone, pcbZoneFillSource, pcbZoneFillStatus, type PcbZoneFill } from './pcbZones';
import type { ModuleDef, Project } from './types';

const module: ModuleDef = { id: 'test.zone.integration', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [2, 2, 1] } }] }, pins: [{ id: '1', name: 'Signal', kind: 'passive', pos: [0, 0] }], footprint: { width: 2, height: 2 } };
const lookup = (project: Project) => makeLookup(project, () => undefined);
function fixture(): Project {
  const project = createProject('Zone integration geometry fixture'); project.customModules = [module];
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ id, name: id, moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = ['N1', 'N2'].map((id, i) => ({ id, name: id, nodes: project.parts.slice(i * 2, i * 2 + 2).map((part) => ({ partId: part.id, pinId: '1' })) }));
  project.pcb.placements = Object.fromEntries(project.parts.map((part, i) => [part.id, { x: 10 + i * 15, y: 20, rotation: 0, side: 'top' as const }]));
  project.pcb.zones = [normalizePcbZone({ id: 'Z1', netId: 'N1', layer: 'top', polygon: { outer: [[5, 5], [75, 5], [75, 45], [5, 45]] } }, project.pcb)];
  return project;
}
// Tests command/source composition; actual polygon filling is exercised by native provider tests.
function geometryFill(project: Project): PcbZoneFill {
  return { source: pcbZoneFillSource(project, lookup(project)), engine: 'kicad', version: '10.0.8', zones: project.pcb.zones!.map((zone) => ({ zoneId: zone.id, netId: zone.netId, layer: zone.layer, polygons: [zone.polygon] })) };
}

it('validates atomic route/refill against canonical regenerated IDs and rounded dimensions', () => {
  const before = fixture(), original = structuredClone(before);
  const route: Extract<Command, { type: 'pcb.route.set' }> = { type: 'pcb.route.set', projectId: before.id, boardId: 'PCB1', traces: [{ net: 'N1', layer: 'top', width: .25041, points: [[10.00041, 20], [25.00041, 20]] }], vias: [{ net: 'N1', at: [20.00041, 20], drill: .40041, diameter: .80041 }] };
  const rounded = applyCommand(before, route, lookup(before)).project, fill = geometryFill(rounded);
  const atomic = applyCommand(before, { ...route, zoneFill: fill }, lookup(before)).project;
  expect(atomic.pcb.traces[0]).toMatchObject({ id: 'TR1', width: .25, points: [[10, 20], [25, 20]] });
  expect(atomic.pcb.vias[0]).toMatchObject({ id: 'VI1', at: [20, 20], drill: .4, diameter: .8 });
  expect(currentPcbZoneFill(atomic, lookup(atomic))).toEqual(fill); expect(before).toEqual(original);
  const unrounded = structuredClone(rounded); unrounded.pcb.traces[0].points[0][0] = 10.00041;
  expect(() => applyCommand(before, { ...route, zoneFill: geometryFill(unrounded) }, lookup(before))).toThrow(/changed while/);
  const differentIds = structuredClone(rounded); differentIds.pcb.traces[0].id = 'pns:temporary';
  expect(() => applyCommand(before, { ...route, zoneFill: geometryFill(differentIds) }, lookup(before))).toThrow(/changed while/);
  expect(() => applyCommand(before, { ...route, zoneFill: geometryFill(before) }, lookup(before))).toThrow(/changed while/);
  expect(before).toEqual(original);
});

it('retargets zones through net merges, prunes deleted nets and leaves old geometry explicitly stale', () => {
  const before = fixture();
  before.pcb.zones!.push(normalizePcbZone({ ...before.pcb.zones![0], id: 'Z2', netId: 'N2', locked: true }, before.pcb));
  before.pcb.zoneFill = geometryFill(before);
  const merged = applyCommand(before, { type: 'net.connect', pins: [{ partId: 'J1', pinId: '1' }, { partId: 'J3', pinId: '1' }], net: 'N1' }, lookup(before)).project;
  expect(merged.nets).toHaveLength(1); expect(merged.pcb.zones!.map((zone) => zone.netId)).toEqual(['N1', 'N1']); expect(merged.pcb.zones![1].locked).toBe(true);
  expect(pcbZoneFillStatus(merged, lookup(merged))).toBe('stale');
  expect(() => normalizeProject(JSON.parse(JSON.stringify(merged)))).not.toThrow();
  const removed = applyCommand(merged, { type: 'net.remove', net: 'N1' }, lookup(merged)).project;
  expect(removed.pcb.zones).toEqual([]); expect(currentPcbZoneFill(removed, lookup(removed))).toBeNull();
  expect(() => normalizeProject(JSON.parse(JSON.stringify(removed)))).not.toThrow();
  const partRemoved = applyCommand(before, { type: 'part.remove', ids: ['J3', 'J4'] }, lookup(before)).project;
  expect(partRemoved.pcb.zones!.map((zone) => zone.id)).toEqual(['Z1']);
});

it('prunes only regions whose net leaves its physical board and never transfers polygons as schematic membership', () => {
  const original = fixture(); original.pcb.zones!.push(normalizePcbZone({ ...original.pcb.zones![0], id: 'Z2', netId: 'N2' }, original.pcb));
  const created = applyCommand(original, { type: 'board.create', name: 'Second' }, lookup(original));
  const boardId = String(created.result.boardId);
  const moved = applyCommand(created.project, { type: 'board.assign', partIds: ['J3', 'J4'], boardId }, lookup(created.project)).project;
  expect(moved.pcb.zones!.map((zone) => zone.id)).toEqual(['Z1']); expect(boardLayout(moved, boardId).zones).toBeUndefined();
  const partial = applyCommand(created.project, { type: 'board.assign', partIds: ['J3'], boardId }, lookup(created.project)).project;
  expect(partial.pcb.zones!.map((zone) => zone.id)).toEqual(['Z1', 'Z2']);
  expect(original.pcb.zones).toHaveLength(2);
});

it('rejects board resizing or layer reduction that invalidates pours or keepouts without mutating the source', () => {
  const project = fixture(), before = structuredClone(project);
  const invalid: Command[] = [{ type: 'pcb.board', width: 50 }, { type: 'pcb.configure', configuration: { height: 30 } }];
  for (const command of invalid) expect(() => applyCommand(project, command, lookup(project))).toThrow(/inside the board/);
  expect(project).toEqual(before);
  const layered = fixture(); layered.pcb.stackup = { copperLayers: 4, thickness: 1.6 }; layered.pcb.zones![0].layer = 'inner2';
  expect(() => applyCommand(layered, { type: 'pcb.configure', configuration: { stackup: { copperLayers: 2 } } }, lookup(layered))).toThrow(/enabled copper layer/);
  layered.pcb.zones![0].layer = 'top'; layered.pcb.keepouts = [normalizePcbKeepout({ id: 'K1', layers: ['inner2'], polygon: { outer: [[10, 10], [20, 10], [20, 15], [10, 15]] } }, layered.pcb)];
  const old = structuredClone(layered);
  expect(() => applyCommand(layered, { type: 'pcb.configure', configuration: { stackup: { copperLayers: 2 } } }, lookup(layered))).toThrow(/enabled copper layer/);
  expect(layered).toEqual(old);
});
