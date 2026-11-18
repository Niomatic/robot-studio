import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import { normalizePcbZone, pcbZoneFillSource } from '@core/pcbZones';
import type { ModuleDef } from '@core/types';
import { boardPoint3d, projectBoardScene } from './board3d';
import { buildBoardGeometry } from './boardGeometry';

it('extrudes supplied native zone holes on their actual layer and replaces stale copper with outlines', () => {
  const project = createProject('Native fill display'); project.pcb.width = 50; project.pcb.height = 40;
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  const def: ModuleDef = { id: 'test', name: 'Logical terminal', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'SIG', name: 'Signal', kind: 'passive' }], footprint: { width: 1, height: 1, pads: [], offboardPins: ['SIG'] } };
  project.parts = [{ id: 'J1', name: 'Terminal', moduleId: def.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.nets = [{ id: 'GND', name: 'GND', nodes: [{ partId: 'J1', pinId: 'SIG' }] }];
  project.pcb.placements.J1 = { x: 2, y: 2, side: 'top', rotation: 0 };
  project.pcb.zones = [normalizePcbZone({ id: 'ZONE1', netId: 'GND', layer: 'inner2', polygon: { outer: [[5, 5], [45, 5], [45, 35], [5, 35]], holes: [[[15, 15], [15, 25], [25, 25], [25, 15]]] } }, project.pcb)];
  const lookup = () => def;
  project.pcb.zoneFill = { engine: 'kicad', version: '10.0.8', source: pcbZoneFillSource(project, lookup, 'PCB1'), zones: [{ zoneId: 'ZONE1', netId: 'GND', layer: 'inner2', polygons: [structuredClone(project.pcb.zones[0].polygon)] }] };
  const before = JSON.stringify(project), scene = projectBoardScene(project, lookup, 'PCB1'), geometry = buildBoardGeometry(scene), material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    expect(scene.zoneFillStatus).toBe('current'); expect(geometry.copper.has('top')).toBe(false);
    const copper = geometry.copper.get('inner2')!, z = scene.layers.find((layer) => layer.id === 'inner2')!.z;
    expect(copper.boundingBox!.min.z).toBeCloseTo(z - scene.copperThickness / 2); expect(copper.boundingBox!.max.z).toBeCloseTo(z + scene.copperThickness / 2);
    const hits = (x: number, y: number) => { const point = boardPoint3d(50, 40, x, y); return new Raycaster(new Vector3(...point, 10), new Vector3(0, 0, -1)).intersectObject(new Mesh(copper, material)); };
    expect(hits(10, 10).length).toBeGreaterThan(0); expect(hits(20, 20)).toHaveLength(0); expect(hits(1, 1)).toHaveLength(0);
    expect(JSON.stringify(project)).toBe(before);
  } finally { geometry.dispose(); material.dispose(); }
  project.pcb.zones[0].clearance += .1;
  const stale = projectBoardScene(project, lookup, 'PCB1'), staleGeometry = buildBoardGeometry(stale);
  // Out of date, the last fill is shown (brief 158); a region with none is shown by its outline.
  try { expect(stale.zones).toHaveLength(1); expect(stale.regionOutlines).toHaveLength(0); expect(stale.zoneFillStatus).toBe('stale'); expect(staleGeometry.copper.size).toBe(1); expect(stale.warnings.join(' ')).toMatch(/out of date/); }
  finally { staleGeometry.dispose(); }
});
