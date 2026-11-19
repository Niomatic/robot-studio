import { Quaternion, Vector3 } from 'three';
import { DEG2RAD, eulerDegFromQuat, poseMatrix, quatFromEulerDeg, toVec3, v3 } from './math';
import type { MechPort, PartInstance, Vec3 } from './types';

type Pose = Pick<PartInstance, 'position' | 'rotation'>;

/** The underside a board component is seated by: its footprint's origin, facing down. What a board holds it by in the robot (brief 181). */
export const SEAT_PORT: MechPort = { id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Underside' };

/** A port's position and outward axis in world space. */
export function portWorld(part: Pose, port: MechPort): { position: Vec3; axis: Vec3 } {
  const position = v3(port.position).applyMatrix4(poseMatrix(part.position, part.rotation));
  const axis = v3(port.axis).normalize().applyQuaternion(quatFromEulerDeg(part.rotation));
  return { position: toVec3(position), axis: toVec3(axis, 5) };
}

/**
 * Two ports face each other (axes opposed) when both are faces, or when a shaft goes
 * into a hole. Otherwise (shaft through a bore, axis on axis) the axes are aligned.
 */
export function defaultOpposed(a: MechPort, b: MechPort): boolean {
  if (a.kind === 'face' && b.kind === 'face') return true;
  const pair = `${a.kind}>${b.kind}`;
  return pair === 'hole>shaft' || pair === 'shaft>hole';
}

export interface MateOptions {
  offset?: number;
  flip?: boolean;
  angle?: number;
}

/**
 * Pose for part `b` that brings its port onto port `a`.
 * `offset` slides b along a's axis; `angle` spins b about the shared axis.
 */
export function solveMate(aPart: Pose, aPort: MechPort, bPart: Pose, bPort: MechPort, opts: MateOptions = {}): { position: Vec3; rotation: Vec3 } {
  const { offset = 0, flip = false, angle = 0 } = opts;
  const qa = quatFromEulerDeg(aPart.rotation);
  const axisA = v3(aPort.axis).normalize().applyQuaternion(qa);
  const pointA = v3(aPort.position).applyMatrix4(poseMatrix(aPart.position, aPart.rotation));

  const opposed = defaultOpposed(aPort, bPort) !== flip;
  const targetAxis = opposed ? axisA.clone().negate() : axisA.clone();

  const qb = quatFromEulerDeg(bPart.rotation);
  const currentAxis = v3(bPort.axis).normalize().applyQuaternion(qb);
  let q = new Quaternion().setFromUnitVectors(currentAxis, targetAxis).multiply(qb);
  if (angle) q = new Quaternion().setFromAxisAngle(targetAxis, angle * DEG2RAD).multiply(q);
  q.normalize();

  const target = pointA.add(axisA.multiplyScalar(offset));
  const position = target.sub(new Vector3(...bPort.position).applyQuaternion(q));
  return { position: toVec3(position), rotation: eulerDegFromQuat(q) };
}
