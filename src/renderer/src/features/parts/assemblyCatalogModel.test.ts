import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance } from '@core/types';
import { assemblyContents, assemblyTree } from './assemblyCatalogModel';

describe('Parts assembly catalog', () => {
  it('keeps project order and preserves ancestry when searching for a nested assembly', () => {
    const project = createProject('Robot fixture');
    project.assemblies = [
      { id: 'A3', name: 'Drive', parentId: 'A1' },
      { id: 'A1', name: 'Leg' },
      { id: 'A2', name: 'Body' },
      { id: 'A4', name: 'Foot', parentId: 'A3', description: 'Ground contact' },
    ];
    const tree = assemblyTree(project.assemblies, '');
    expect(tree.matching.map(({ id }) => id)).toEqual(['A1', 'A3', 'A4', 'A2']);
    expect(tree.branches.map(({ assembly }) => assembly.id)).toEqual(['A1', 'A2']);
    for (const query of [' FoOt ', 'a4', 'drive › foot', 'Ground contact']) {
      const { branches, matching, visible } = assemblyTree(project.assemblies, query);
      expect(matching.map(({ id }) => id)).toEqual(['A4']);
      const [leg] = branches;
      const [drive] = leg.children;
      const [foot] = drive.children;
      expect([leg, drive, foot].map(({ assembly, matches }) => [assembly.id, matches])).toEqual([['A1', false], ['A3', false], ['A4', true]]);
      expect(visible.get('A1')?.name).toBe('Leg');
      expect(visible.has('A2')).toBe(false);
    }
    expect(assemblyTree(project.assemblies, 'Leg').matching.map(({ id }) => id)).toEqual(['A1', 'A3', 'A4']);
    expect(assemblyTree(project.assemblies, 'missing').branches).toEqual([]);
  });

  it('includes custom parts, motors and boards at every depth and counts a mounted component with its board', () => {
    const project = createProject('Robot fixture');
    const part = (id: string, moduleId: string, assemblyId: string): PartInstance => ({ id, moduleId, name: id, assemblyId, position: [0, 0, 0], rotation: [0, 0, 0] });
    const board: ModuleDef = { id: 'board.pcb1', name: 'Controller', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [] }, board: { id: 'PCB1', source: 'fixture' } };
    project.assemblies = [{ id: 'A1', name: 'Leg' }, { id: 'A2', name: 'Drive', parentId: 'A1' }];
    project.customModules = [board];
    project.parts = [part('Plate', 'custom.plate', 'A1'), part('Motor', 'catalog.motor', 'A2'), part('PCB', board.id, 'A2'), part('Chip', 'catalog.chip', 'A2')];
    project.pcb.placements.Chip = { x: 0, y: 0, rotation: 0, side: 'top' };

    const result = assemblyContents(project, 'A1');
    expect(result.parts.map(({ id }) => id)).toEqual(['Plate', 'Motor', 'PCB']);
    expect(result.previewIds).toEqual(['Plate', 'Motor', 'PCB', 'Chip']);
    expect(assemblyContents(project, 'A2').parts.map(({ id }) => id)).toEqual(['Motor', 'PCB']);
    expect(assemblyContents(project, 'missing')).toEqual({ parts: [], previewIds: [] });
  });
});
