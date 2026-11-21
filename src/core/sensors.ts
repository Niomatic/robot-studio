import { isFiniteVec3 } from './math';
import type { Project, Vec3 } from './types';

export const SENSOR_ID = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;
export const SENSOR_NAME_MAX = 80;
export const MIN_CONTACT_RADIUS_MM = 0.01;

/** Ideal simulated sensors. Sites use their mounted part's local frame. */
export type SimulationSensor = { id: string; name: string } & (
  | { kind: 'imu'; partId: string; position_mm: Vec3; rotation_deg: Vec3 }
  | { kind: 'joint_encoder'; jointId: string }
  | { kind: 'foot_contact'; partId: string; position_mm: Vec3; radius_mm: number }
);

/** Joint encoder coordinates are relative to the model's zero, in radians or metres. */
export type SensorReading =
  | { kind: 'imu'; acceleration_m_s2: Vec3; angular_velocity_rad_s: Vec3 }
  | { kind: 'joint_encoder'; position: number; velocity: number; unit: 'rad' | 'm' }
  | { kind: 'foot_contact'; normal_force_N: number };

export function normalizeSimulationSensor(raw: unknown): SimulationSensor {
  const sensor = raw as SimulationSensor | null;
  if (!sensor || typeof sensor.id !== 'string' || !SENSOR_ID.test(sensor.id)) throw new Error('Sensor id must start with a letter and contain up to 48 letters, digits, underscores or dashes.');
  const name = typeof sensor.name === 'string' ? sensor.name.trim() : '';
  if (!name || name.length > SENSOR_NAME_MAX) throw new Error(`Sensor name must contain 1–${SENSOR_NAME_MAX} characters.`);
  const base = { id: sensor.id, name };
  if (sensor.kind === 'joint_encoder') {
    if (typeof sensor.jointId !== 'string' || !sensor.jointId) throw new Error('A joint encoder needs a joint mate id.');
    return { ...base, kind: sensor.kind, jointId: sensor.jointId };
  }
  if (sensor.kind !== 'imu' && sensor.kind !== 'foot_contact') throw new Error('Sensor kind must be imu, joint_encoder or foot_contact.');
  if (typeof sensor.partId !== 'string' || !sensor.partId || !isFiniteVec3(sensor.position_mm)) throw new Error('A mounted sensor needs a part id and three finite local coordinates in mm.');
  const site = { ...base, partId: sensor.partId, position_mm: [...sensor.position_mm] as Vec3 };
  if (sensor.kind === 'imu') {
    if (!isFiniteVec3(sensor.rotation_deg)) throw new Error('IMU orientation needs three finite Euler XYZ angles in degrees.');
    return { ...site, kind: sensor.kind, rotation_deg: [...sensor.rotation_deg] };
  }
  if (typeof sensor.radius_mm !== 'number' || !Number.isFinite(sensor.radius_mm) || sensor.radius_mm < MIN_CONTACT_RADIUS_MM) {
    throw new Error(`A foot contact radius must be at least ${MIN_CONTACT_RADIUS_MM} mm.`);
  }
  return { ...site, kind: sensor.kind, radius_mm: sensor.radius_mm };
}

export function normalizeSimulationSensors(raw: unknown): SimulationSensor[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Project simulation sensors must be a list.');
  const sensors = raw.map(normalizeSimulationSensor);
  if (new Set(sensors.map((sensor) => sensor.id)).size !== sensors.length) throw new Error('Simulation sensor ids must be unique.');
  return sensors;
}

/** A removed target leaves a visible finding so the sensor can be reassigned. */
export function sensorAttachmentIssue(project: Pick<Project, 'parts' | 'mates'>, sensor: SimulationSensor): string | undefined {
  if (sensor.kind === 'joint_encoder') {
    return project.mates.some((mate) => mate.id === sensor.jointId && mate.joint)
      ? undefined : `Joint ${sensor.jointId} does not exist.`;
  }
  const part = project.parts.find((candidate) => candidate.id === sensor.partId);
  return part && !part.route ? undefined : `Part ${sensor.partId} is not a rigid part of the robot.`;
}
