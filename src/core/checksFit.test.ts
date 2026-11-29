import { expect, it } from 'vitest';
import { runChecks } from './checks';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import type { ModuleLookup, Project } from './types';

it('calls a bored part loose on its shaft, but not a washer, whose standard gives it clearance', () => {
  let project: Project = createProject('Fits');
  const lookup: ModuleLookup = (id) => project.customModules.find((m) => m.id === id);
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, lookup);
    project = out.project;
    return out.result as { id: string };
  };
  const geometry = { primitives: [{ shape: { type: 'box', size: [5, 5, 5] } }] };
  const bore = { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 3.2 };
  for (const module of [
    { id: 't.rod', name: 'Rod', geometry, ports: [{ id: 'shaft', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: 3 }] },
    { id: 't.washer', name: 'Washer', category: 'fastener', geometry, ports: [bore] },
    { id: 't.pulley', name: 'Pulley', geometry, ports: [bore] },
  ]) run({ type: 'module.define', module } as Command);
  const [rod, washer, pulley] = ['t.rod', 't.washer', 't.pulley'].map((moduleId) => run({ type: 'part.add', moduleId }).id);
  run({ type: 'mate.create', a: { partId: rod, portId: 'shaft' }, b: { partId: washer, portId: 'bore' } });
  run({ type: 'mate.create', a: { partId: rod, portId: 'shaft' }, b: { partId: pulley, portId: 'bore' }, offset: 10 });
  expect(runChecks(project, lookup).filter((i) => i.code === 'mate.fit').map((i) => i.parts)).toEqual([[rod, pulley]]);
});
