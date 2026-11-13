import { applyCommand, type Command } from '../commands';
import { createProject } from '../project';
import type { ModuleLookup, Project } from '../types';

/**
 * The robot the core tests share: a two-link arm. Part 0 is the base, part 1 the upper
 * arm on joint "shoulder" (±90°), part 2 the lower arm on joint "elbow" (±120°); both
 * joints turn about +Z and both arms are 100 mm long.
 */

/** A base with an upright axle, and a 100 mm arm that turns on it and carries an axle at its tip. */
const BASE = {
  id: 'test.base',
  name: 'Base',
  geometry: { primitives: [{ shape: { type: 'box', size: [40, 40, 10] }, position: [0, 0, 5] }] },
  ports: [{ id: 'axle', kind: 'shaft', position: [0, 0, 10], axis: [0, 0, 1], diameter: 5 }],
};
const ARM = {
  id: 'test.arm',
  name: 'Arm',
  geometry: { primitives: [{ shape: { type: 'box', size: [100, 10, 4] }, position: [50, 0, 2] }] },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5 },
    { id: 'tip', kind: 'shaft', position: [100, 0, 4], axis: [0, 0, 1], diameter: 5 },
  ],
};

const none: ModuleLookup = () => undefined;

export function buildArm(): { project: Project; run: (cmd: Command) => Record<string, unknown>; lookup: ModuleLookup } {
  const state = { project: createProject('arm') };
  const run = (cmd: Command) => {
    const out = applyCommand(state.project, cmd, none);
    state.project = out.project;
    return out.result;
  };
  run({ type: 'module.define', module: BASE });
  run({ type: 'module.define', module: ARM });
  const base = run({ type: 'part.add', moduleId: 'test.base', position: [0, 0, 0] }).id as string;
  const upper = run({ type: 'part.add', moduleId: 'test.arm' }).id as string;
  const lower = run({ type: 'part.add', moduleId: 'test.arm' }).id as string;
  const shoulder = run({ type: 'mate.create', a: { partId: base, portId: 'axle' }, b: { partId: upper, portId: 'bore' } }).id as string;
  const elbow = run({ type: 'mate.create', a: { partId: upper, portId: 'tip' }, b: { partId: lower, portId: 'bore' } }).id as string;
  run({ type: 'joint.define', mateId: shoulder, joint: { name: 'shoulder', min: -90, max: 90 } });
  run({ type: 'joint.define', mateId: elbow, joint: { name: 'elbow', min: -120, max: 120 } });
  return {
    get project() {
      return state.project;
    },
    run,
    lookup: (id) => state.project.customModules.find((m) => m.id === id),
  };
}
