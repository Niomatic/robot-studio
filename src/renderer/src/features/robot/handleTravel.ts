import type { Quaternion, Vector3 } from 'three';
import { RAD2DEG } from '@core/math';
import type { JointType } from '@core/types';

/**
 * How far a joint handle has been dragged from rest: degrees turned about the joint axis
 * (right-hand rule, −180 … 180) or mm slid along it. The handle's own Z lies on the axis.
 */
export function handleTravel(type: JointType, rest: Quaternion, now: { quaternion: Quaternion; position: Vector3 }, anchor: Vector3, direction: Vector3): number {
  if (type === 'prismatic') return now.position.clone().sub(anchor).dot(direction);
  const turn = rest.clone().invert().multiply(now.quaternion);
  const degrees = 2 * Math.atan2(turn.z, turn.w) * RAD2DEG;
  return degrees > 180 ? degrees - 360 : degrees < -180 ? degrees + 360 : degrees;
}
