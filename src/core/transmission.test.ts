import { expect, it } from 'vitest';
import { actuatorIssues } from './actuatorChecks';
import type { ActuatorProfile } from './actuators';
import { codeModel } from './codegen/model';
import { robotFile } from './codegen/robotFile';
import { applyCommand, type Command } from './commands';
import { buildMjcf } from './mjcf';
import { packProject, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { buildRobotModel } from './robotModel';
import { linearProfile } from './transmission';
import type { ModuleLookup, Project } from './types';

const box = (size: [number, number, number]) => [{ shape: { type: 'box' as const, size } }];
const MODULES = [
  { id: 't.rail', name: 'Rail', mass_g: 400, geometry: { primitives: box([500, 20, 40]) }, ports: [{ id: 'axis', kind: 'face', position: [250, 0, 0], axis: [1, 0, 0] }] },
  { id: 't.carriage', name: 'Carriage', mass_g: 50, geometry: { primitives: box([40, 30, 10]) }, ports: [{ id: 'slide', kind: 'face', position: [0, 0, 0], axis: [-1, 0, 0] }] },
  { id: 't.motor', name: 'Stepper', category: 'motor', mass_g: 300, geometry: { primitives: box([42, 42, 40]) } },
  { id: 't.pulley', name: 'GT2 20T', category: 'transmission', mass_g: 4, specs: { travel_per_rev_mm: 40 }, geometry: { primitives: box([16, 16, 16]) } },
  { id: 't.spacer', name: 'Spacer', mass_g: 1, geometry: { primitives: box([8, 8, 8]) } },
];
const profile: ActuatorProfile = { mode: 'position', stall_Nm: 0.5, no_load_rad_s: 100, reducer_ratio: 1, rotor_inertia_kg_m2: 8e-6, delay_s: 0, source: { kind: 'assumed', reference: 'Synthetic stepper' } };

function slide(): { project: Project; lookup: ModuleLookup; run: (cmd: Command) => Record<string, unknown>; ids: Record<string, string> } {
  let project = createProject('Slide');
  const lookup: ModuleLookup = (id) => project.customModules.find((m) => m.id === id);
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, lookup);
    project = out.project;
    return out.result as Record<string, unknown>;
  };
  for (const module of MODULES) run({ type: 'module.define', module } as Command);
  const [rail, carriage, motor, pulley, spacer] = MODULES.map((m) => run({ type: 'part.add', moduleId: m.id, position: [0, 0, 100] }).id as string);
  const mate = run({ type: 'mate.create', a: { partId: rail, portId: 'axis' }, b: { partId: carriage, portId: 'slide' }, offset: -200 }).id as string;
  run({ type: 'actuator.set', partId: motor, profile });
  return { get project() { return project; }, lookup, run, ids: { rail, carriage, motor, pulley, spacer, mate } } as never;
}

it('drives a slide through the pulley that names its travel per motor turn', () => {
  const s = slide();
  const { mate, motor, pulley, spacer } = s.ids;
  s.run({ type: 'joint.define', mateId: mate, joint: { type: 'prismatic', name: 'X', min: -50, max: 150, actuator: motor } });
  expect(actuatorIssues(s.project, s.lookup).map((i) => i.code)).toEqual(['actuator.transmission_missing']);

  expect(() => s.run({ type: 'joint.define', mateId: mate, joint: { min: -50, max: 150, transmission: spacer } })).toThrow(/no travel per turn/);
  expect(() => s.run({ type: 'joint.define', mateId: mate, joint: { type: 'revolute', min: -10, max: 10, transmission: pulley } })).toThrow(/Only a slide/);
  s.run({ type: 'joint.define', mateId: mate, joint: { min: -50, max: 150, transmission: pulley } });
  expect(s.project.mates.find((m) => m.id === mate)?.joint).toMatchObject({ type: 'prismatic', actuator: motor, transmission: pulley });
  expect(actuatorIssues(s.project, s.lookup)).toEqual([]);

  // The motor's 0.5 N·m through 40 mm per turn pushes 0.5 · 2π / 0.04 ≈ 78.5 N; 100 rad/s moves it 0.64 m/s.
  const joint = buildRobotModel(s.project, s.lookup).joints.find((j) => j.id === mate)!;
  expect(joint.actuator?.profile?.stall_Nm).toBeCloseTo(78.54, 2);
  expect(joint.actuator?.profile?.no_load_rad_s).toBeCloseTo(0.6366, 4);
  expect(buildMjcf(s.project, s.lookup).xml).toMatch(/<dcmotor name="[^"]+" joint="[^"]+" input="pos" nominal="1 78\.539\d* 0\.636\d*"/);

  const model = codeModel(s.project, s.lookup, 'U1');
  expect(model.joints[0].per_rev_mm).toBe(40);
  expect(robotFile(model, 'U1', 'c')).toContain('float per_rev;');

  // A turning joint keeps no transmission, and a part that goes takes its role with it.
  s.run({ type: 'joint.define', mateId: mate, joint: { type: 'revolute', min: -10, max: 10 } });
  expect(s.project.mates.find((m) => m.id === mate)?.joint?.transmission).toBeUndefined();
  s.run({ type: 'joint.define', mateId: mate, joint: { type: 'prismatic', min: -50, max: 150, transmission: pulley } });
  s.run({ type: 'part.remove', ids: [pulley] });
  expect(s.project.mates.find((m) => m.id === mate)?.joint?.transmission).toBeUndefined();
});

it('scales gains and inertia by the square of the transmission, so the slide feels the motor it has', () => {
  const k = (2 * Math.PI) / 0.008; // an 8 mm lead screw
  const linear = linearProfile({ ...profile, kp: 2, kd: 0.1, reducer_ratio: 3 }, 8);
  expect(linear.kp).toBeCloseTo(2 * k * k, 6);
  expect(linear.kd).toBeCloseTo(0.1 * k * k, 6);
  expect(linear.rotor_inertia_kg_m2 * linear.reducer_ratio ** 2).toBeCloseTo(8e-6 * 9 * k * k, 9);
});

it('fastens a fixed base to the world and keeps it, the transmission too, through the package', () => {
  const s = slide();
  const { mate, motor, pulley } = s.ids;
  s.run({ type: 'joint.define', mateId: mate, joint: { type: 'prismatic', name: 'X', min: -50, max: 150, actuator: motor, transmission: pulley } });
  expect(buildMjcf(s.project, s.lookup).xml).toContain('<freejoint');
  expect(s.run({ type: 'project.meta', fixedBase: true })).toMatchObject({ fixedBase: true });
  expect(buildMjcf(s.project, s.lookup).xml).not.toContain('<freejoint');
  expect(() => s.run({ type: 'driveBase.set', base: { kind: 'differential', wheels: [] } } as never)).toThrow(/fastened to the world/);

  const pack = packProject({ project: s.project, library: [], generator: 'fixture' });
  const restored = normalizeProject(unpackProject(pack.manifest, (path) => pack.texts[path]).project);
  expect(restored.fixedBase).toBe(true);
  expect(restored.mates.find((m) => m.id === mate)?.joint?.transmission).toBe(pulley);

  s.run({ type: 'project.meta', fixedBase: false });
  expect(s.project.fixedBase).toBeUndefined();
});
