import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { PartGroup, PartInstance, Project } from '@core/types';
import { assemblyKey, fastenerKey, groupKey, pathToAssembly, pathToPart, treeRows, type PartFacts, type TreeRow } from './treeModel';

// The module id says what a part is: "motion.servo", "structure.screw" (a fastener), …
const facts: PartFacts = {
  groupOf: (part) => part.group ?? (part.moduleId.split('.')[0] as PartGroup),
  isFastener: (part) => part.moduleId.endsWith('.screw'),
};

const part = (id: string, moduleId: string, assemblyId?: string): PartInstance => ({ id, moduleId, name: id, position: [0, 0, 0], rotation: [0, 0, 0], ...(assemblyId ? { assemblyId } : {}) });

/** A body with a leg in it, an empty gripper, and parts of three groups. */
function robot(): Project {
  const project = createProject('Tree');
  project.assemblies = [
    { id: 'A1', name: 'Body' },
    { id: 'A2', name: 'Leg', parentId: 'A1' },
    { id: 'A3', name: 'Gripper' },
  ];
  project.parts = [part('P1', 'structure.plate', 'A1'), part('P2', 'structure.link', 'A2'), part('M1', 'motion.servo', 'A2'), part('F1', 'structure.screw', 'A2'), part('F2', 'structure.screw', 'A2'), part('U1', 'electronics.board')];
  return project;
}

const say = (row: TreeRow): string =>
  row.kind === 'group' ? `${row.group} ${row.count}` : row.kind === 'assembly' ? `${'  '.repeat(row.depth)}[${row.assembly.name}] ${row.partCount}` : row.kind === 'part' ? `${'  '.repeat(row.depth)}${row.part.id}` : `${'  '.repeat(row.depth)}screws ${row.ids.length}`;

describe('the outline: groups first', () => {
  it('starts as the five groups, folded, each with its count', () => {
    expect(treeRows(robot(), new Set(), facts).map(say)).toEqual(['structure 4', 'motion 1', 'electronics 1', 'wiring 0', 'cover 0']);
  });

  it('opens a group onto its sub-assemblies and parts, and leaves out sub-assemblies that hold nothing of it', () => {
    const open = new Set([groupKey('structure'), assemblyKey('structure', 'A1'), assemblyKey('structure', 'A2'), groupKey('electronics')]);
    expect(treeRows(robot(), open, facts).map(say)).toEqual([
      'structure 4',
      '  [Body] 4',
      '    [Leg] 3',
      '      P2',
      '      screws 2',
      '    P1',
      // The gripper is empty: it belongs to no group yet, so every open group lists it.
      '  [Gripper] 0',
      'motion 1',
      'electronics 1',
      '  [Gripper] 0',
      '  U1',
      'wiring 0',
      'cover 0',
    ]);
  });

  it('counts only the parts of the group inside a sub-assembly', () => {
    const rows = treeRows(robot(), new Set([groupKey('motion'), assemblyKey('motion', 'A1')]), facts);
    expect(rows.map(say).slice(1, 5)).toEqual(['motion 1', '  [Body] 1', '    [Leg] 1', '  [Gripper] 0']);
  });

  it('unfolds to a part: its group, its sub-assemblies there, and the screw fold for a screw', () => {
    const project = robot();
    expect(new Set(pathToPart(project, project.parts[2], facts))).toEqual(new Set([groupKey('motion'), assemblyKey('motion', 'A2'), assemblyKey('motion', 'A1')]));
    const keys = pathToPart(project, project.parts[3], facts);
    expect(keys).toContain(fastenerKey('structure', 'A2'));
    expect(treeRows(project, new Set(keys), facts).map(say)).toContain('        F1');
  });

  it('follows a part that was moved to another group', () => {
    const project = robot();
    project.parts[0].group = 'cover';
    expect(treeRows(project, new Set([groupKey('cover'), assemblyKey('cover', 'A1')]), facts).map(say).slice(-4)).toEqual(['cover 1', '  [Body] 1', '    P1', '  [Gripper] 0']);
  });

  it('lists the wires as they are: no sub-assemblies under Wires', () => {
    const project = robot();
    project.parts.push({ ...part('W1', 'wiring.lead'), route: [{ partId: 'M1' }, { partId: 'U1' }] }, { ...part('W2', 'wiring.lead'), route: [{ partId: 'P1' }, { partId: 'U1' }] });
    const rows = treeRows(project, new Set([groupKey('wiring')]), facts).map(say);
    expect(rows.slice(rows.indexOf('wiring 2'), rows.indexOf('cover 0'))).toEqual(['wiring 2', '  W1', '  W2']);
    expect(pathToPart(project, project.parts[6], facts)).toEqual([groupKey('wiring')]);
  });

  it('unfolds to a sub-assembly in the first group it has parts of, an empty one under Structure', () => {
    const project = robot();
    expect(pathToAssembly(project, 'A2', facts)).toEqual([groupKey('structure'), assemblyKey('structure', 'A1')]);
    expect(pathToAssembly(project, 'A3', facts)).toEqual([groupKey('structure')]);
  });
});
