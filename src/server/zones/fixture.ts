import { normalizePcbKeepout, normalizePcbZone } from '@core/pcbZones';
import { electricalFixture } from '../kicad/fixture';

/** A small real-pad carrier for native pour, keepout and export integration checks. */
export function zoneFixture() {
  const project = electricalFixture(), def = project.customModules[0];
  def.geometry = { primitives: [] };
  def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: 2, height: 2, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [1.8, 1.8], drill: .8, shape: 'circle' }], courtyard: [[-1, -1], [1, -1], [1, 1], [-1, 1]] };
  project.parts = ['J1', 'J2', 'J3'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'GND', name: 'GND', nodes: ['J1', 'J2'].map((partId) => ({ partId, pinId: 'SIG' })) }, { id: 'SIG', name: 'SIGNAL', nodes: [{ partId: 'J3', pinId: 'SIG' }] }];
  const pcb = project.pcb;
  pcb.width = 30; pcb.height = 20; pcb.traces = []; pcb.vias = [];
  pcb.placements = { J1: { x: 5, y: 10, rotation: 0, side: 'top' }, J2: { x: 10, y: 10, rotation: 0, side: 'top' }, J3: { x: 15, y: 10, rotation: 0, side: 'top' } };
  pcb.zones = [normalizePcbZone({ id: 'GNDplane', netId: 'GND', layer: 'top', polygon: { outer: [[1, 1], [29, 1], [29, 19], [1, 19]], holes: [[[2, 2], [3, 2], [3, 3], [2, 3]]] }, clearance: .5, minThickness: .2, thermalGap: .3, thermalSpokeWidth: .3, islandRemoval: 'never' }, pcb)];
  pcb.keepouts = [normalizePcbKeepout({ id: 'K1', layers: ['top'], polygon: { outer: [[20, 4], [25, 4], [25, 16], [20, 16]], holes: [] } }, pcb)];
  return project;
}
