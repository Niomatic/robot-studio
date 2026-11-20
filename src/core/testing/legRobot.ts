import { applyCommand, type Command } from '../commands';
import { createProject } from '../project';
import type { ModuleLookup, Project } from '../types';

/**
 * A small robot for the physics model's tests: a 200 × 200 × 20 mm slab lying on the ground (2 kg), a hip post standing on
 * it on joint "hip" (about +Z), and a 120 mm arm on joint "knee" (about +Y) that reaches out level from the top of the post,
 * 60 mm up. The knee turned positive swings the arm down into the slab — the arm is no neighbour of the slab, so it hits it.
 * A pin (a fastener) is fixed to the arm's tip. The post drives both joints with a 3 N·m servo.
 */

const SLAB = {
  id: 'test.slab',
  name: 'Slab',
  mass_g: 2000,
  geometry: { primitives: [{ shape: { type: 'box', size: [200, 200, 20] }, position: [0, 0, 10] }] },
  ports: [{ id: 'hip', kind: 'shaft', position: [0, 0, 20], axis: [0, 0, 1], diameter: 5 }],
};
const POST = {
  id: 'test.post',
  name: 'Post',
  mass_g: 100,
  specs: { stall_torque_Nm: 3, speed_dps: 300 },
  geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 40] }, position: [0, 0, 20] }] },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5 },
    { id: 'knee', kind: 'shaft', position: [0, 0, 40], axis: [0, 1, 0], diameter: 5 },
  ],
};
const ARM = {
  id: 'test.limb',
  name: 'Limb',
  mass_g: 100,
  geometry: { primitives: [{ shape: { type: 'box', size: [120, 10, 10] }, position: [60, 0, 0] }] },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 1, 0], diameter: 5 },
    { id: 'tip', kind: 'face', position: [120, 0, 5], axis: [0, 0, 1] },
  ],
};
const PIN = {
  id: 'test.pin',
  name: 'Pin',
  category: 'fastener',
  mass_g: 2,
  geometry: { primitives: [{ shape: { type: 'cylinder', radius: 2, height: 8 }, position: [0, 0, 4] }] },
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
};

export function buildLegRobot(): { project: Project; lookup: ModuleLookup; ids: { slab: string; post: string; limb: string; pin: string; hip: string; knee: string } } {
  let project = createProject('Leg robot');
  const none: ModuleLookup = () => undefined;
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, none);
    project = out.project;
    return out.result as { id: string };
  };
  for (const module of [SLAB, POST, ARM, PIN]) run({ type: 'module.define', module });
  const slab = run({ type: 'part.add', moduleId: SLAB.id, position: [0, 0, 0] }).id;
  const post = run({ type: 'part.add', moduleId: POST.id }).id;
  const limb = run({ type: 'part.add', moduleId: ARM.id }).id;
  const pin = run({ type: 'part.add', moduleId: PIN.id }).id;
  const hip = run({ type: 'mate.create', a: { partId: slab, portId: 'hip' }, b: { partId: post, portId: 'bore' } }).id;
  const knee = run({ type: 'mate.create', a: { partId: post, portId: 'knee' }, b: { partId: limb, portId: 'bore' } }).id;
  run({ type: 'mate.create', a: { partId: limb, portId: 'tip' }, b: { partId: pin, portId: 'seat' } });
  run({ type: 'joint.define', mateId: hip, joint: { name: 'hip', min: -90, max: 90, actuator: post } });
  run({ type: 'joint.define', mateId: knee, joint: { name: 'knee', min: -120, max: 120, actuator: post } });
  const final = project;
  return { project: final, lookup: (id) => final.customModules.find((m) => m.id === id), ids: { slab, post, limb, pin, hip, knee } };
}
