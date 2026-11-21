import { EventEmitter, on } from 'node:events';
import { expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import type { DriveFrame } from '@core/drive';
import { buildMjcf } from '@core/mjcf';
import { packProject, unpackProject } from '@core/package';
import { normalizeProject } from '@core/project';
import { buildRobotModel } from '@core/robotModel';
import { buildLegRobot } from '@core/testing/legRobot';
import type { SimulationSensor } from '@core/sensors';
import { writeUrdf } from '@core/urdf';
import type { ProjectStore } from '../store';
import { localDrive } from './DriveApi';
import { DriveService } from './DriveService';
import { openDrive, simulateStand } from './SimEngine';

it('packages sensor definitions and resolves mounted axes, encoder motion and sole load in MuJoCo', async () => {
  const { project: original, lookup, ids } = buildLegRobot();
  const sensors: SimulationSensor[] = [
    { id: 'SN1', name: 'Base IMU', kind: 'imu', partId: ids.slab, position_mm: [3, 0, 10], rotation_deg: [90, 0, 0] },
    { id: 'SN2', name: 'Hip encoder', kind: 'joint_encoder', jointId: ids.hip },
    { id: 'SN3', name: 'Base contact', kind: 'foot_contact', partId: ids.slab, position_mm: [0, 0, 0], radius_mm: 150 },
  ];
  let project = original;
  for (const sensor of sensors) project = applyCommand(project, { type: 'sensor.set', sensor }, lookup).project;
  const pkg = packProject({ project, library: [], generator: 'test' });
  expect(Object.keys(pkg.texts)).toContain('mechanical/sensors.json');
  const restored = normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project);
  expect(restored.sensors).toEqual(sensors);
  const model = buildRobotModel(restored, lookup);
  expect(model.sensors?.[0]).toMatchObject({ pos: [0.003, 0, 0.01] });
  expect(writeUrdf(model).notes).toContain('Use the MJCF export for the 3 configured simulation sensors and their measurement frames. Standard URDF does not describe their simulated readings.');

  const mjcf = buildMjcf(restored, lookup);
  expect(mjcf.xml).toContain('<touch name="rs_sensor_SN3_touch" site="rs_sensor_SN3"/>');
  const stand = await simulateStand(mjcf);
  const imu = stand.sensors?.SN1;
  if (imu?.kind !== 'imu') throw new Error('Expected the mounted IMU to have two vector channels.');
  expect(imu.acceleration_m_s2[1]).toBeCloseTo(9.81, 1);
  expect(Math.hypot(...imu.angular_velocity_rad_s)).toBeLessThan(0.1);
  const contact = stand.sensors?.SN3;
  if (contact?.kind !== 'foot_contact') throw new Error('Expected the base contact to have a normal-force channel.');
  expect(contact.normal_force_N).toBeCloseTo(model.mass_kg * 9.81, 0);

  const drive = await openDrive(mjcf);
  try {
    for (let n = 0; n < 10; n++) drive.advance(0.05, {});
    const moving = drive.advance(0.05, { [ids.hip]: 40 }).sensors?.SN2;
    if (moving?.kind !== 'joint_encoder') throw new Error('Expected hip position and velocity.');
    expect(moving.unit).toBe('rad');
    expect(moving.position).toBeGreaterThan(0);
    expect(moving.velocity).toBeGreaterThan(0);
  } finally {
    drive.close();
  }
});

it('rejects bad declarations and reports a sensor whose attachment later disappears', () => {
  const { lookup, ids, project } = buildLegRobot();
  const imu: SimulationSensor = { id: 'SN1', name: 'IMU', kind: 'imu', partId: ids.slab, position_mm: [0, 0, 0], rotation_deg: [0, 0, 0] };
  expect(() => applyCommand(project, { type: 'sensor.set', sensor: { ...imu, partId: 'missing' } }, lookup)).toThrow(/not a rigid part/);
  expect(() => applyCommand(project, { type: 'sensor.set', sensor: { ...imu, rotation_deg: [0, NaN, 0] } }, lookup)).toThrow(/Euler XYZ/);
  const added = applyCommand(project, { type: 'sensor.set', sensor: imu }, lookup).project;
  const hidden = { ...added, parts: added.parts.map((part) => part.id === ids.slab ? { ...part, visible: false } : part) };
  const model = buildRobotModel(hidden, lookup);
  expect(model.sensors).toBeUndefined();
  expect(model.notes).toContain(`Sensor IMU (SN1) is omitted: part ${ids.slab} is absent from this physics model.`);
  const removed = applyCommand(added, { type: 'sensor.remove', id: imu.id }, lookup).project;
  expect(removed.sensors).toBeUndefined();
});

it('streams native contact readings from a passive drive with no actuator', async () => {
  const { project, lookup, ids } = buildLegRobot();
  project.parts = project.parts.filter((part) => part.id === ids.slab);
  project.mates = [];
  project.sensors = [{ id: 'SN1', kind: 'foot_contact', name: 'Base contact', partId: ids.slab, position_mm: [0, 0, 0], radius_mm: 150 }];
  const store = Object.assign(new EventEmitter(), { project, lookup }) as ProjectStore;
  const drive = new DriveService(store, localDrive);
  try {
    expect(await drive.start()).toMatchObject({ joints: 0 });
    for await (const [sample] of on(drive, 'frame', { signal: AbortSignal.timeout(2_000) })) {
      const frame: DriveFrame = sample;
      if (frame.t < 0.1) continue;
      const contact = frame.sensors?.SN1;
      if (contact?.kind !== 'foot_contact') throw new Error('Expected a contact reading in the live passive simulation.');
      expect(contact.normal_force_N).toBeCloseTo(2 * 9.81, 0);
      break;
    }
  } finally {
    drive.stop();
  }
});
