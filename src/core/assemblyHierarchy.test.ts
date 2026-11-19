import { describe, expect, it } from 'vitest';
import { hierarchyOf, isInside, partIdsInside } from './assembly';
import { createProject } from './project';
import type { PartInstance, Project } from './types';

const part = (id: string, extra: Partial<PartInstance> = {}): PartInstance => ({ id, moduleId: 'm', name: `Part ${id}`, position: [0, 0, 0], rotation: [0, 0, 0], ...extra });

const project: Project = {
  ...createProject('Walker'),
  assemblies: [{ id: 'A1', name: 'Leg' }, { id: 'A2', name: 'Foot', parentId: 'A1' }, { id: 'A3', name: 'Body' }],
  parts: [
    part('P1', { assemblyId: 'A3' }),
    part('P2', { assemblyId: 'A1' }),
    part('P3', { assemblyId: 'A2' }),
    part('P4'),
    // A wire from the body to the foot, and one that stays on the body.
    part('W1', { route: [{ partId: 'P1' }, { partId: 'P3' }] }),
    part('W2', { route: [{ partId: 'P1' }, { partId: 'P4' }] }),
  ],
};

describe('the parts inside a sub-assembly', () => {
  it('are its own, those of what is nested in it, and the wires tied to one of them', () => {
    expect([...partIdsInside(project, 'A1')!].sort()).toEqual(['P2', 'P3', 'W1']);
    expect([...partIdsInside(project, 'A2')!].sort()).toEqual(['P3', 'W1']);
    expect([...partIdsInside(project, 'A3')!].sort()).toEqual(['P1', 'W1', 'W2']);
    expect(partIdsInside(project, null)).toBeNull();
  });

  it('are the parts isInside says, one by one', () => {
    for (const id of ['A1', 'A2', 'A3']) {
      const inside = partIdsInside(project, id)!;
      for (const p of project.parts) expect(inside.has(p.id), `${p.id} in ${id}`).toBe(isInside(project, p, id));
    }
  });
});

describe('the hierarchy a thing sits in', () => {
  it('goes from the robot through every sub-assembly down to the part', () => {
    expect(hierarchyOf(project, { part: 'P3' })).toEqual([
      { kind: 'robot', name: 'Walker' },
      { kind: 'assembly', id: 'A1', name: 'Leg' },
      { kind: 'assembly', id: 'A2', name: 'Foot' },
      { kind: 'part', id: 'P3', name: 'Part P3', wire: false },
    ]);
    expect(hierarchyOf(project, { part: 'P4' })).toEqual([{ kind: 'robot', name: 'Walker' }, { kind: 'part', id: 'P4', name: 'Part P4', wire: false }]);
  });

  it('ends at a sub-assembly when that is what is asked about', () => {
    expect(hierarchyOf(project, { assembly: 'A2' }).map((level) => (level.kind === 'robot' ? 'robot' : level.id))).toEqual(['robot', 'A1', 'A2']);
  });

  it('hangs a wire straight under the robot, and is empty for what is not there', () => {
    expect(hierarchyOf(project, { part: 'W1' })).toEqual([{ kind: 'robot', name: 'Walker' }, { kind: 'part', id: 'W1', name: 'Part W1', wire: true }]);
    expect(hierarchyOf(project, { part: 'nope' })).toEqual([]);
    expect(hierarchyOf(project, { assembly: 'nope' })).toEqual([]);
  });
});
