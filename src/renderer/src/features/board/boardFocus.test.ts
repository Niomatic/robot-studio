import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { boardFocusBounds } from './boardFocus';

it('frames actual copper extents and rotated component courtyards without inventing locations', () => {
  const project = createProject('Focus');
  const def: ModuleDef = { id: 'header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, footprint: { width: 20, height: 5 } };
  project.parts = [{ id: 'J1', name: 'Header', moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.pcb.placements.J1 = { x: 30, y: 40, rotation: 90, side: 'bottom' };
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'bottom', width: 1, points: [[-10, -20], [100, 70]] }, { id: 'T2', netId: 'N2', layer: 'top', width: 1, points: [[200, 200], [300, 300]] }];
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [105, 80], diameter: 2, drill: .8 }];
  expect(boardFocusBounds(project, () => def, { kind: 'net', id: 'N1' })).toEqual({ x0: -15.5, y0: -25.5, x1: 111, y1: 86 });
  expect(boardFocusBounds(project, () => def, { kind: 'part', id: 'J1' })).toEqual({ x0: 22.5, y0: 25, x1: 37.5, y1: 55 });
  expect(boardFocusBounds(project, () => def, { kind: 'part', id: 'missing' })).toBeNull();
  expect(boardFocusBounds(project, () => def, { kind: 'net', id: 'unplaced-net' })).toBeNull();
  expect(boardFocusBounds(project, () => def, { kind: 'copper', id: 'V1' })).toEqual({ x0: 99, y0: 74, x1: 111, y1: 86 });
});
