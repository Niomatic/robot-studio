import type { RobotSensor } from './robotModel';

const TAGS = {
  imu: ['accelerometer', 'gyro'],
  joint_encoder: ['jointpos', 'jointvel'],
  foot_contact: ['touch'],
} as const;

export function sensorChannelNames(sensor: RobotSensor): string[] {
  return TAGS[sensor.kind].map((tag) => `${sensor.mj}_${tag}`);
}

export function writeMjcfSensors(sensors: readonly RobotSensor[], vec: (values: readonly number[]) => string) {
  const sites = new Map<string, string[]>();
  const channels: string[] = [];
  for (const sensor of sensors) {
    const names = sensorChannelNames(sensor);
    const target = sensor.kind === 'joint_encoder' ? `joint="${sensor.joint}"` : `site="${sensor.mj}"`;
    TAGS[sensor.kind].forEach((tag, i) => channels.push(`<${tag} name="${names[i]}" ${target}/>`));
    if (sensor.kind === 'joint_encoder') continue;
    const size = sensor.kind === 'imu' ? 0.001 : sensor.radius;
    const quat = sensor.kind === 'imu' ? ` quat="${vec(sensor.quat)}"` : '';
    const site = `<site name="${sensor.mj}" type="sphere" pos="${vec(sensor.pos)}"${quat} size="${size}" rgba="0 0 0 0"/>`;
    const own = sites.get(sensor.body);
    if (own) own.push(site);
    else sites.set(sensor.body, [site]);
  }
  return { sites, channels };
}
