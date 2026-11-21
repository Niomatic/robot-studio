import type { SensorReading, SimulationSensor } from '@core/sensors';

export const SENSOR_LABEL: Record<SimulationSensor['kind'], string> = {
  imu: 'IMU', joint_encoder: 'Joint encoder', foot_contact: 'Foot contact',
};

const fixed = (value: number) => Number(value.toFixed(3)).toString();
const xyz = (values: number[]) => values.map(fixed).join(', ');

export function sensorReadingText(reading: SensorReading): string[] {
  switch (reading.kind) {
    case 'imu': return [`Acceleration ${xyz(reading.acceleration_m_s2)} m/s²`, `Angular velocity ${xyz(reading.angular_velocity_rad_s)} rad/s`];
    case 'joint_encoder': return [`Position ${fixed(reading.position)} ${reading.unit}`, `Velocity ${fixed(reading.velocity)} ${reading.unit}/s`];
    case 'foot_contact': return [`Normal force ${fixed(reading.normal_force_N)} N`];
  }
}
