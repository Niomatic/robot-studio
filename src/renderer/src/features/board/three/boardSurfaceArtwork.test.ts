import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { projectBoardScene } from './board3d';
import { boardSurfaceArtwork } from './boardSurfaceArtwork';
import { boardSurfaceMaterials } from './boardSurfaceMaterials';

it('derives side-specific review marks from actual footprints without fabricating components or moving project data', () => {
  const project = createProject(); project.pcb.width = 60; project.pcb.height = 40;
  const def: ModuleDef = { id: 'test.header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, footprint: { width: 10, height: 4 }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [1, 0] }] };
  project.parts = ['J1', 'J2'].map((id) => ({ id, moduleId: def.id, name: id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 90, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'bottom' } };
  const before = JSON.stringify(project), scene = projectBoardScene(project, () => def, 'PCB1');
  const top = boardSurfaceArtwork(scene, 'top'), bottom = boardSurfaceArtwork(scene, 'bottom');
  expect(top.labels.map((label) => label.text)).toEqual(['J1', 'PCB1  60 × 40 mm']);
  expect(bottom.labels.map((label) => label.text)).toEqual(['J2', 'PCB1  60 × 40 mm']);
  expect(top.lines).toHaveLength(4); expect(bottom.lines).toHaveLength(4);
  expect(top.labels[0].at[0]).toBeCloseTo(-20);
  expect(top.labels[0].at[1]).toBeCloseTo(15.9);
  expect(bottom.labels[0].at).toEqual([10, -2.9]);
  expect(top.pads).toHaveLength(2); expect(bottom.pads).toEqual(top.pads);
  expect(JSON.stringify(project)).toBe(before);
});

it('keeps outer tracks under the configured mask and switches to metal only for X-ray', () => {
  const normal = boardSurfaceMaterials('green', false), xray = boardSurfaceMaterials('green', true);
  expect(normal.mask.color).not.toBe(normal.edge.color);
  expect(normal.track.metalness).toBeLessThan(normal.pad.metalness);
  expect(normal.mask.opacity).toBe(1); expect(normal.mask.depthWrite).toBe(true);
  expect(xray.track.color).toBe(xray.pad.color);
  expect(xray.track.metalness).toBe(xray.pad.metalness);
  expect(xray.mask.opacity).toBeLessThan(.2); expect(xray.mask.depthWrite).toBe(false);
});
