import { quatFromEulerDeg } from '../math';
import type { SimulationSensor } from '../sensors';
import type { PartInstance, Vec3 } from '../types';
import { applyQuat } from './collision';
import type { RobotJoint, RobotSensor } from './types';

interface SensorBody {
  name: string;
  origin: Vec3;
  hasContactGeometry: boolean;
}

/** Converts part-local sensor mounts to world-aligned model body frames. */
export function resolveRobotSensors(
  declared: readonly SimulationSensor[],
  parts: ReadonlyMap<string, PartInstance>,
  joints: readonly RobotJoint[],
  bodyFor: (partId: string) => SensorBody | undefined,
  notes: string[],
): RobotSensor[] {
  const jointsById = new Map(joints.map((joint) => [joint.id, joint]));
  return declared.flatMap((sensor): RobotSensor[] => {
    const base = { id: sensor.id, name: sensor.name, mj: `rs_sensor_${sensor.id}` };
    if (sensor.kind === 'joint_encoder') {
      const joint = jointsById.get(sensor.jointId);
      if (joint) return [{ ...base, kind: sensor.kind, joint: joint.mj, unit: joint.type === 'prismatic' ? 'm' : 'rad' }];
      notes.push(`Sensor ${sensor.name} (${sensor.id}) is omitted: joint ${sensor.jointId} is absent from this physics model.`);
      return [];
    }
    const part = parts.get(sensor.partId);
    const body = bodyFor(sensor.partId);
    if (!part || !body) {
      notes.push(`Sensor ${sensor.name} (${sensor.id}) is omitted: part ${sensor.partId} is absent from this physics model.`);
      return [];
    }
    const q = quatFromEulerDeg(part.rotation);
    const offset = applyQuat(q, sensor.position_mm);
    const pos = offset.map((value, axis) => (value + part.position[axis] - body.origin[axis]) / 1000) as Vec3;
    const site = { ...base, body: body.name, pos };
    if (sensor.kind === 'imu') {
      const turned = q.multiply(quatFromEulerDeg(sensor.rotation_deg));
      return [{ ...site, kind: sensor.kind, quat: [turned.w, turned.x, turned.y, turned.z] }];
    }
    if (!body.hasContactGeometry) {
      notes.push(`Sensor ${sensor.name} (${sensor.id}) is omitted: its body has no contact geometry.`);
      return [];
    }
    return [{ ...site, kind: sensor.kind, radius: sensor.radius_mm / 1000 }];
  });
}
