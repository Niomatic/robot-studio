import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { boardFocusBounds, revealView } from './boardFocus';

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

it('brings a part shown from elsewhere into view only when it is not, keeping the zoom unless it must zoom out (brief 183)', () => {
  const size = { width: 1000, height: 800 }, view = { k: 4, x: 0, y: 112 };
  // 10 mm square at (20, 20): on screen 80…120 across, 192…232 down — in view, nothing moves.
  expect(revealView(view, size, { x0: 20, y0: 20, x1: 30, y1: 30 })).toBeNull();
  // Far right: centred on it at the same zoom.
  const moved = revealView(view, size, { x0: 400, y0: 20, x1: 410, y1: 30 })!;
  expect(moved.k).toBe(4);
  expect(405 * moved.k + moved.x).toBeCloseTo(500);
  expect(25 * moved.k + moved.y).toBeCloseTo((112 + 776) / 2);
  // Larger than the view at this zoom: zoomed out until it fits, never in.
  const out = revealView(view, size, { x0: 0, y0: 0, x1: 400, y1: 100 })!;
  expect(out.k).toBeLessThan(4);
  expect(400 * out.k).toBeLessThanOrEqual(1000 - 72 + 1e-9);
});
