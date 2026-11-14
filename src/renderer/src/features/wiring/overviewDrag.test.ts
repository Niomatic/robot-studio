import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { overviewDragConflict, overviewDragPoint, overviewDragSource } from './overviewDrag';

describe('overview drag source guards', () => {
  it('captures the raw persisted override rather than a view default and tolerates another node moving', () => {
    const project = createProject('Shared layout');
    const source = overviewDragSource(project, 'actuators');
    expect(source.stored).toBeNull();
    project.schematicOverview = { positions: { batteries: { x: -200, y: 300 } } };
    expect(overviewDragConflict(project, source)).toBeNull();
    expect(Object.keys(project.schematicOverview.positions)).toEqual(['batteries']);
  });
  it('rejects a same-node move, override removal, project switch or board removal', () => {
    const project = createProject('Shared layout');
    project.schematicOverview = { positions: { actuators: { x: 10, y: 20 } } };
    const source = overviewDragSource(project, 'actuators');
    project.schematicOverview.positions.actuators.x = 30;
    expect(source.stored).toEqual({ x: 10, y: 20 });
    expect(overviewDragConflict(project, source)).toContain('changed elsewhere');
    delete project.schematicOverview.positions.actuators;
    expect(overviewDragConflict(project, source)).toContain('changed elsewhere');
    expect(overviewDragConflict({ ...project, id: 'another-project' }, source)).toContain('project changed');
    expect(overviewDragConflict(project, overviewDragSource(project, 'board:REMOVED'))).toContain('removed');
  });
  it('distinguishes an absent override from a saved zero and allows matching live values', () => {
    const project = createProject('Shared layout'), missing = overviewDragSource(project, 'modules');
    project.schematicOverview = { positions: { modules: { x: 0, y: 0 } } };
    expect(overviewDragConflict(project, missing)).not.toBeNull();
    expect(overviewDragConflict(project, overviewDragSource(project, 'modules'))).toBeNull();
  });
  it('moves in sheet coordinates, snaps on release and bounds negative and extreme values', () => {
    expect(overviewDragPoint({ x: -60, y: 100 }, { x: 10, y: 20 }, { x: 35, y: -17 })).toEqual({ x: -30, y: 60 });
    expect(overviewDragPoint({ x: 99990, y: -99990 }, { x: 0, y: 0 }, { x: 1000, y: -1000 })).toEqual({ x: 100000, y: -100000 });
  });
});
