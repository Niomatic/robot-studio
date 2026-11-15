import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import type { ModuleLookup, Project } from './types';

const library: ModuleLookup = (id) => BUILTIN_CATALOG.find((m) => m.id === id);
const motor = BUILTIN_CATALOG.find((m) => m.category === 'motor')!;
const bearing = BUILTIN_CATALOG.find((m) => m.category === 'bearing')!;

function run(project: Project, cmd: Command) {
  return applyCommand(project, cmd, library);
}

describe('copying parts (part.duplicate)', () => {
  const start = [
    { type: 'part.add', moduleId: motor.id, position: [0, 0, 0] },
    { type: 'part.add', moduleId: bearing.id, position: [60, 20, 5], rotation: [0, 90, 0] },
  ] as Command[];
  const base = start.reduce((p, cmd) => run(p, cmd).project, createProject('Copies'));
  const [m, b] = base.parts;

  it('copies one part beside itself, as before', () => {
    const { project, result } = run(base, { type: 'part.duplicate', id: m.id });
    const copy = project.parts.find((p) => p.id === result.id)!;
    expect(copy.moduleId).toBe(m.moduleId);
    expect(copy.position[0]).toBeGreaterThan(m.position[0]);
    expect(copy.position.slice(1)).toEqual(m.position.slice(1));
  });

  it('copies several in one step, keeping where they stand to each other', () => {
    const { project, result } = run(base, { type: 'part.duplicate', ids: [m.id, b.id] });
    const ids = result.ids as string[];
    expect(ids).toHaveLength(2);
    expect(project.parts).toHaveLength(4);
    const [cm, cb] = ids.map((id) => project.parts.find((p) => p.id === id)!);
    const shift = (result.translate as number[])[0];
    expect(shift).toBeGreaterThan(0);
    expect(cm.position).toEqual([m.position[0] + shift, m.position[1], m.position[2]]);
    expect(cb.position).toEqual([b.position[0] + shift, b.position[1], b.position[2]]);
    expect(cb.rotation).toEqual(b.rotation);
    // Each copy is its own part with an id of its own.
    expect(new Set(project.parts.map((p) => p.id)).size).toBe(4);
  });

  it('refuses nothing to copy, a part named twice, and a part that is not there', () => {
    expect(() => run(base, { type: 'part.duplicate', ids: [] })).toThrow(/No part ids/);
    expect(() => run(base, { type: 'part.duplicate', ids: [m.id, m.id] })).toThrow(/twice/);
    expect(() => run(base, { type: 'part.duplicate', ids: [m.id, 'X99'] })).toThrow();
  });
});
