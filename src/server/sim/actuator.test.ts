import { expect, it } from 'vitest';
import { actuatorIssues } from '@core/actuatorChecks';
import { fitActuatorStep } from '@core/actuatorStep';
import { normalizeActuator, resolveActuator, type ActuatorProfile } from '@core/actuators';
import { applyCommand } from '@core/commands';
import { buildMjcf } from '@core/mjcf';
import { packProject, unpackProject } from '@core/package';
import { normalizeProject } from '@core/project';
import { buildLegRobot } from '@core/testing/legRobot';
import { openDrive } from './SimEngine';

const profile: ActuatorProfile = {
  mode: 'position', stall_Nm: 3, no_load_rad_s: 6, reducer_ratio: 10, rotor_inertia_kg_m2: 0.000001,
  delay_s: 0.024, kp: 4, kd: 0.3, source: { kind: 'assumed', reference: 'Synthetic regression fixture' },
};

it('fits a delayed position recording, replacing only the measured response parameters', () => {
  const delay = 0.064;
  const inertia = 0.01;
  const origin = 0.1;
  const target = -0.18;
  const w = 28;
  const d = 0.66;
  const r = Math.sqrt(1 - d * d);
  const samples = Array.from({ length: 151 }, (_, i) => {
    const t_s = i * 0.005;
    const time = Math.max(0, t_s - delay);
    const phase = w * r * time;
    return { t_s, position_rad: origin + (target - origin) * (1 - Math.exp(-d * w * time) * (Math.cos(phase) + d / r * Math.sin(phase))) };
  });
  const input = { target_rad: target, effective_inertia_kg_m2: inertia, samples, reference: 'Bench A simulation recording' };
  const result = fitActuatorStep(profile, input);
  expect(result.profile.source).toEqual({ kind: 'identified', reference: input.reference, nominal_reference: profile.source.reference });
  expect(result.profile.delay_s).toBeCloseTo(delay, 2);
  expect(result.profile.kp).toBeCloseTo(inertia * w ** 2, 0);
  expect(result.profile.kd).toBeCloseTo(2 * inertia * w * d, 1);
  expect(result.profile.stall_Nm).toBe(profile.stall_Nm);
  expect(result.rms_rad).toBeLessThan(0.002);
  expect(() => fitActuatorStep(profile, { ...input, samples: samples.map((p) => ({ ...p, position_rad: origin })) })).toThrow(/halfway/);
  expect(() => fitActuatorStep(profile, { ...input, effective_inertia_kg_m2: 1 })).toThrow(/stall torque/);
  expect(() => normalizeActuator({ ...profile, reducer_ratio: Infinity })).toThrow(/reducer/);
});

it('keeps explicit models in the project and reports a joint whose driver lacks its model', () => {
  const { project, lookup, ids } = buildLegRobot();
  const part = project.parts.find((item) => item.id === ids.post)!;
  const driver = lookup(part.moduleId)!;
  expect(resolveActuator(part, driver).assumed).toBe(true);
  const override = applyCommand(project, { type: 'actuator.set', partId: ids.post, profile }, lookup).project;
  const pack = packProject({ project: override, library: [], generator: 'fixture' });
  const restored = normalizeProject(unpackProject(pack.manifest, (path) => pack.texts[path]).project);
  expect(restored.parts.find((item) => item.id === ids.post)?.actuator).toEqual(profile);
  expect(part.actuator).toBeUndefined();
  const missing = (id: string) => id === driver.id ? { ...driver, specs: {} } : lookup(id);
  expect(actuatorIssues(project, missing)).toHaveLength(2);
  expect(actuatorIssues(restored, missing)).toEqual([]);
});

it('uses the specified DC motor response and command delay in the real engine', async () => {
  const { project, lookup, ids } = buildLegRobot();
  const updated = applyCommand(project, { type: 'actuator.set', partId: ids.post, profile }, lookup).project;
  const model = buildMjcf(updated, lookup);
  expect(model.xml).toContain('armature="0.0001"');
  expect(model.xml).toContain('input="pos" nominal="1 3 6"');
  const drive = await openDrive(model);
  try {
    const target = { [ids.hip]: 30 };
    const beforeCommand = drive.advance(0.012, target);
    expect(Math.abs(beforeCommand.joints[ids.hip])).toBeLessThan(0.1);
    const afterCommand = drive.advance(0.08, target);
    expect(afterCommand.joints[ids.hip]).toBeGreaterThan(2);
    expect(afterCommand.load).toBeLessThanOrEqual(100);
  } finally {
    drive.close();
  }
});
