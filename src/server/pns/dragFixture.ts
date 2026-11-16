import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';

/** Connected copper on both nets, so a native edit must preserve real pad groups. */
export function copperDragFixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-native-drag-')));
  store.project = electricalFixture();
  const project = store.project, def = project.customModules[0];
  def.geometry = { primitives: [] };
  def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: 1.6, height: 1.6, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [1.2, 1.2], drill: .6, shape: 'circle' }], courtyard: [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]] };
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'A', name: 'A', nodes: ['J1', 'J2'].map((partId) => ({ partId, pinId: 'SIG' })) }, { id: 'B', name: 'B', nodes: ['J3', 'J4'].map((partId) => ({ partId, pinId: 'SIG' })) }];
  project.pcb.width = 30; project.pcb.height = 20;
  project.pcb.rules = { signalWidth: .5, powerWidth: .5, clearance: .2, edgeClearance: .5 };
  project.pcb.placements = Object.fromEntries(([[5, 5], [25, 5], [2, 12], [28, 12]] as [number, number][]).map(([x, y], index) => [`J${index + 1}`, { x, y, rotation: 0, side: 'top' as const }]));
  project.pcb.traces = [
    { id: 'A0', netId: 'A', layer: 'top', width: .5, points: [[5, 5], [10, 10]] },
    { id: 'A1', netId: 'A', layer: 'top', width: .5, points: [[10, 10], [20, 10]] },
    { id: 'A2', netId: 'A', layer: 'top', width: .5, points: [[20, 10], [25, 5]] },
    { id: 'B0', netId: 'B', layer: 'top', width: .5, points: [[2, 12], [28, 12]] },
  ];
  return store;
}

export function viaDragFixture() {
  const store = copperDragFixture();
  store.project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  store.project.pcb.placements.J1.y = 10; store.project.pcb.placements.J2.y = 10;
  store.project.pcb.traces = [
    { id: 'A0', netId: 'A', layer: 'top', width: .5, points: [[5, 10], [15, 10]] },
    { id: 'A1', netId: 'A', layer: 'inner2', width: .5, points: [[15, 10], [25, 10]] },
  ];
  store.project.nets = store.project.nets.slice(0, 1);
  store.project.parts = store.project.parts.slice(0, 2);
  delete store.project.pcb.placements.J3; delete store.project.pcb.placements.J4;
  store.project.pcb.vias = [{ id: 'V1', netId: 'A', at: [15, 10], drill: .4, diameter: .8 }];
  return store;
}
