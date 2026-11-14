import { expect, it } from 'vitest';
import { PASSIVES } from '../catalog/passives';
import { applyCommand, type Command } from '../commands';
import { createProject } from '../project';

it('schematic placement changes drawing coordinates without moving a physical part and rejects corrupt input atomically', () => {
  const def = PASSIVES[0], lookup = () => def;
  const added = applyCommand(createProject(), { type: 'part.add', moduleId: def.id }, lookup);
  const id = String(added.result.id), before = structuredClone(added.project);
  const updated = applyCommand(added.project, { type: 'part.update', id, patch: { schematic: { x: 120.24, y: -40.19 } } }, lookup).project;
  expect(updated.parts[0].schematic).toEqual({ x: 120.2, y: -40.2 });
  expect(updated.parts[0].position).toEqual(before.parts[0].position);
  expect(added.project).toEqual(before);
  for (const schematic of [null, { x: Infinity, y: 0 }, { x: 0, y: NaN }, { x: '120', y: 0 }, { x: 1e308, y: 0 }, { x: 0, y: -1e308 }]) {
    expect(() => applyCommand(added.project, { type: 'part.update', id, patch: { name: 'Invalid transaction', schematic } } as Command, lookup)).toThrow(/finite/);
    expect(added.project).toEqual(before);
  }
});
