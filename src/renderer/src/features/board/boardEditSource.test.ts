import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { boardInteractionConflict, placementEditConflict } from './boardEditSource';

describe('PCB placement source guards', () => {
  it('cancels a drag captured before the component was locked by another actor', () => {
    const project = createProject('Concurrent lock');
    project.parts = [{ id: 'U1', moduleId: 'module', name: 'U1', boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }];
    const previous = { x: 10, y: 20, rotation: 0, side: 'top' as const };
    project.pcb.placements.U1 = { ...previous, locked: true };
    expect(placementEditConflict(project, { projectId: project.id, boardId: 'PCB1' }, 'U1', previous)).toContain('changed elsewhere');
  });
  it('preserves an unrelated placement edit but rejects changed, removed or reassigned target', () => {
    const project = createProject('Board'), source = { projectId: project.id, boardId: 'PCB1' };
    project.parts = ['U1', 'U2'].map((id) => ({ id, moduleId: 'module', name: id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
    project.pcb.placements = { U1: { x: 10, y: 20, rotation: 0, side: 'top' }, U2: { x: 30, y: 20, rotation: 0, side: 'top' } };
    const previous = { ...project.pcb.placements.U1 };
    project.pcb.placements.U2.x = 40;
    expect(placementEditConflict(project, source, 'U1', previous)).toBeNull();
    project.pcb.placements.U1.rotation = 90;
    expect(placementEditConflict(project, source, 'U1', previous)).toContain('changed elsewhere');
    delete project.pcb.placements.U1;
    expect(placementEditConflict(project, source, 'U1', previous)).toContain('changed elsewhere');
    expect(placementEditConflict({ ...project, id: 'different' }, source, 'U1', previous)).toContain('project changed');
    project.parts = [];
    expect(placementEditConflict(project, source, 'U1', previous)).toContain('removed');
  });
  it('rejects queued canvas events after navigation changes while allowing the default board fallback', () => {
    const project = createProject('Navigation'), source = { projectId: project.id, boardId: 'PCB1' };
    project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Aux', pcb: { ...project.pcb, placements: {}, traces: [], vias: [] } }];
    expect(boardInteractionConflict(project, source, null, '2d')).toBeNull();
    expect(boardInteractionConflict(project, source, 'PCB1', '2d')).toBeNull();
    expect(boardInteractionConflict(project, source, 'PCB2', '2d')).toContain('view changed');
    expect(boardInteractionConflict(project, source, 'PCB1', '3d')).toContain('view changed');
    expect(boardInteractionConflict({ ...project, id: 'another' }, source, 'PCB1', '2d')).toContain('project changed');
  });
});
