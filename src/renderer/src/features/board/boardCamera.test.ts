import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { boardCamera, boardDrawingBounds } from './boardCamera';
import type { ModuleDef } from '@core/types';

describe('PCB camera bounds', () => {
  it('keeps independent board and project cameras', () => {
    const a = boardCamera('camera-project', 'PCB1'); a.x = 300; a.revision = 4;
    expect(boardCamera('camera-project', 'PCB2').x).not.toBe(300);
    expect(boardCamera('another-project', 'PCB1').revision).toBe(0);
    expect(boardCamera('camera-project', 'PCB1')).toBe(a);
  });
  it('includes rotated outlying components and off-board copper so defects are visible', () => {
    const project = createProject('Bounds');
    const def: ModuleDef = { id: 'header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, footprint: { width: 20, height: 5 } };
    project.parts = [{ id: 'J1', name: 'Header', moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }];
    project.pcb.placements.J1 = { x: -20, y: 10, rotation: 90, side: 'top' };
    project.pcb.traces.push({ id: 'TR1', netId: 'N1', layer: 'top', width: .5, points: [[-40, -30], [200, 20]] });
    const bounds = boardDrawingBounds(project, () => def);
    expect(bounds.x0).toBeLessThan(-40); expect(bounds.y0).toBeLessThan(-30);
    expect(bounds.x1).toBeGreaterThan(200);
  });
});
