import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance } from '@core/types';
import { assemblyAvatarContents, assemblyAvatarLayout } from './assemblyAvatarsModel';

describe('assembly avatar contents', () => {
  it('groups direct contents by design and folds carried parts into a board within the same branch', () => {
    const project = createProject('Robot fixture');
    const part = (id: string, moduleId: string, assemblyId: string): PartInstance => ({ id, name: id, moduleId, assemblyId, position: [0, 0, 0], rotation: [0, 0, 0] });
    const module = (id: string, name: string): ModuleDef => ({ id, name, domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [] } });
    project.assemblies = [
      { id: 'A1', name: 'Body' },
      { id: 'A2', name: 'Cover', parentId: 'A1' },
      { id: 'A3', name: 'Hinge', parentId: 'A2' },
    ];
    project.customModules = [
      module('fastener', 'M3 screw'),
      { ...module('board.pcb1', 'Controller board'), board: { id: 'PCB1', source: 'fixture' } },
    ];
    project.parts = [
      part('F1', 'fastener', 'A1'), part('PCB', 'board.pcb1', 'A1'), part('F2', 'fastener', 'A1'),
      part('H1', 'hinge', 'A3'), part('IC', 'chip', 'A1'), part('Cover plate', 'plate', 'A2'), part('U2', 'chip', 'A2'),
      { ...part('Wire', 'wire', 'A1'), route: [{ partId: 'PCB' }, { partId: 'H1' }] },
    ];
    project.pcb.placements.IC = { x: 0, y: 0, rotation: 0, side: 'top' };
    project.pcb.placements.U2 = { x: 2, y: 0, rotation: 0, side: 'top' };

    const items = assemblyAvatarContents(project, (id) => project.customModules.find((def) => def.id === id));
    expect(items.get('A1')).toEqual([
      { kind: 'assembly', id: 'A2', name: 'Cover', quantity: 1 },
      { kind: 'part', id: 'F1', moduleId: 'fastener', name: 'M3 screw', quantity: 2 },
      { kind: 'part', id: 'PCB', moduleId: 'board.pcb1', name: 'PCB', quantity: 1 },
    ]);
    expect(items.get('A2')?.map(({ id }) => id)).toEqual(['A3', 'Cover plate', 'U2']);
    expect(items.get('A3')?.map(({ name }) => name)).toEqual(['H1']);
  });

  it('sizes one row of avatar cells with space reserved for overflow', () => {
    const layout = (total: number, width: number) => assemblyAvatarLayout(total, width, 30, 5);
    expect(layout(0, 400)).toEqual({ visible: 0, overflow: 0 });
    expect(layout(20, 29)).toEqual({ visible: 0, overflow: 0 });
    expect(layout(1, 30)).toEqual({ visible: 1, overflow: 0 });
    expect(layout(20, 30)).toEqual({ visible: 0, overflow: 20 });
    expect(layout(20, 65)).toEqual({ visible: 1, overflow: 19 });
    expect(layout(5, 170)).toEqual({ visible: 5, overflow: 0 });
    expect(layout(12, 500)).toEqual({ visible: 12, overflow: 0 });
    expect(layout(20, 500)).toEqual({ visible: 11, overflow: 9 });
  });
});
