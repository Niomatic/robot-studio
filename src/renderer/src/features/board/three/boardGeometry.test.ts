import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { projectBoardScene } from './board3d';
import { buildBoardGeometry } from './boardGeometry';

it('cuts real bores through FR4 and routed copper while retaining annular pads and nonplated mounting holes', () => {
  const project = createProject();
  const def: ModuleDef = { id: 'test.header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
  project.parts.push({ id: 'J1', moduleId: def.id, name: 'Test connector', boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] });
  project.pcb.width = 30; project.pcb.height = 30;
  project.pcb.placements.J1 = { x: 15, y: 15, rotation: 0, side: 'top' };
  project.pcb.holes = [{ id: 'H1', at: [5, 5], diameter: 3 }];
  project.pcb.traces.push({ id: 'T1', netId: 'N1', layer: 'top', width: 0.6, points: [[15, 15], [25, 15]] });
  const scene = projectBoardScene(project, () => def, 'PCB1'), display = buildBoardGeometry(scene);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const hits = (x: number, y: number) => {
    const ray = new Raycaster(new Vector3(x, y, 10), new Vector3(0, 0, -1));
    return [...display.dielectric, ...display.copper.values(), ...(display.barrels ? [display.barrels] : [])].flatMap((geometry) => ray.intersectObject(new Mesh(geometry, material)));
  };
  try {
    expect(hits(0, 0)).toHaveLength(0);
    expect(hits(-10, 10)).toHaveLength(0);
    expect(hits(0.68, 0).length).toBeGreaterThan(0);
    expect(hits(5, 0).length).toBeGreaterThan(0);
    expect(display.copper.get('top')!.boundingBox!.max.z).toBeCloseTo(scene.thickness / 2);
    expect(display.copper.get('top')!.groups.map((group) => group.materialIndex)).toEqual([0, 1]);
    expect(display.copper.get('bottom')!.groups.map((group) => group.materialIndex)).toEqual([0]);
    let disposed = 0;
    [...display.dielectric, ...display.copper.values(), display.barrels!].forEach((geometry) => geometry.addEventListener('dispose', () => disposed++));
    display.dispose(); display.dispose();
    expect(disposed).toBe(2 * (display.dielectric.length + display.copper.size + 1));
  } finally { display.dispose(); material.dispose(); }
});

it('shows inner copper only on its configured plane and can hide the visual bores without altering model data', () => {
  const project = createProject(), before = JSON.stringify(project);
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6, copperThickness: 0.035 };
  project.pcb.traces.push({ id: 'T1', netId: 'N1', layer: 'inner1', width: 0.4, points: [[20, 20], [40, 30]] });
  project.pcb.vias.push({ id: 'V1', netId: 'N1', at: [20, 20], diameter: 0.8, drill: 0.4 });
  const source = JSON.stringify(project), scene = projectBoardScene(project, () => undefined, 'PCB1'), display = buildBoardGeometry(scene, false);
  try {
    expect(display.barrels).toBeNull();
    expect(display.copper.get('inner1')!.boundingBox!.min.z).toBeCloseTo(scene.layers[1].z - scene.copperThickness / 2);
    expect(display.copper.get('inner1')!.boundingBox!.max.z).toBeCloseTo(scene.layers[1].z + scene.copperThickness / 2);
    expect(JSON.stringify(project)).toBe(source);
    expect(source).not.toBe(before);
  } finally { display.dispose(); }
});

it('puts each side’s mask only on its outside dielectric cap and retains FR4 cut edges and internal interfaces', () => {
  const project = createProject();
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6, copperThickness: .035 };
  project.pcb.traces.push({ id: 'T1', netId: 'N1', layer: 'top', width: .4, points: [[20, 20], [40, 30]] });
  const display = buildBoardGeometry(projectBoardScene(project, () => undefined, 'PCB1'));
  try {
    expect(display.copper.get('top')!.groups.map((group) => group.materialIndex)).toEqual([1]);
    display.dielectric.forEach((slab, index) => {
      const normals = slab.getAttribute('normal');
      expect(slab.groups.reduce((count, group) => count + group.count, 0)).toBe(normals.count);
      for (const group of slab.groups) for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
        const z = normals.getZ(vertex);
        expect(group.materialIndex).toBe(index === 0 && z > .99 ? 0 : index === display.dielectric.length - 1 && z < -.99 ? 2 : 1);
      }
    });
  } finally { display.dispose(); }
});
