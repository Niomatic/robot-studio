import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import type { Project } from '@core/types';

/** A wired two-module carrier, built only in memory for engine tests. */
export function electricalFixture(): Project {
  let project = createProject('KiCad fixture with spaces');
  const run = (cmd: Command) => { project = applyCommand(project, cmd, () => undefined).project; };
  run({ type: 'module.define', module: {
    id: 'test.header', name: 'Signal header', category: 'controller',
    geometry: { primitives: [{ shape: { type: 'box', size: [5, 8, 2] } }] },
    pins: [{ id: 'SIG', name: 'Signal', kind: 'io', pos: [0, 0] }, { id: 'NC', name: 'Unused', kind: 'passive', pos: [0, 2.54] }],
  } });
  run({ type: 'part.add', moduleId: 'test.header' });
  run({ type: 'part.add', moduleId: 'test.header' });
  const [left, right] = project.parts;
  run({ type: 'net.connect', name: 'SIGNAL', pins: [{ partId: left.id, pinId: 'SIG' }, { partId: right.id, pinId: 'SIG' }] });
  run({ type: 'pcb.place', partId: left.id, x: 20, y: 20 });
  run({ type: 'pcb.place', partId: right.id, x: 40, y: 20 });
  run({ type: 'pcb.trace.add', net: 'SIGNAL', points: [[20, 20], [40, 20]], width: 0.25 });
  return project;
}

export const fixtureLookup = (project: Project) => makeLookup(project, () => undefined);
