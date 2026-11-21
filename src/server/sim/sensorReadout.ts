import { sensorChannelNames } from '@core/mjcfSensors';
import type { RobotSensor } from '@core/robotModel';
import type { SensorReading } from '@core/sensors';
import type { Vec3 } from '@core/types';

function reading(sensor: RobotSensor, data: ArrayLike<number>, [first, second]: number[]): SensorReading | undefined {
  const vector = (at: number): Vec3 => [data[at], data[at + 1], data[at + 2]];
  if (sensor.kind === 'imu') {
    const acceleration = vector(first);
    const angular = vector(second);
    if (acceleration.every(Number.isFinite) && angular.every(Number.isFinite)) {
      return { kind: sensor.kind, acceleration_m_s2: acceleration, angular_velocity_rad_s: angular };
    }
  } else if (sensor.kind === 'joint_encoder') {
    if (Number.isFinite(data[first]) && Number.isFinite(data[second])) {
      return { kind: sensor.kind, position: data[first], velocity: data[second], unit: sensor.unit };
    }
  } else if (Number.isFinite(data[first])) {
    return { kind: sensor.kind, normal_force_N: data[first] };
  }
  return undefined;
}

/** Cache addresses only. MuJoCo's data views must be fetched again after a step. */
export function sensorReader(sensors: readonly RobotSensor[] | undefined, addressOf: (name: string) => number) {
  if (!sensors?.length) return undefined;
  const sources = sensors.map((sensor) => ({ sensor, addresses: sensorChannelNames(sensor).map(addressOf) }));
  return (data: ArrayLike<number>): Record<string, SensorReading> => Object.fromEntries(sources.flatMap(({ sensor, addresses }) => {
    const value = reading(sensor, data, addresses);
    return value ? [[sensor.id, value]] : [];
  }));
}
