import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from './types';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export const round = (v: number, digits = 3): number => {
  const f = 10 ** digits;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export const roundVec = (v: Vec3, digits = 3): Vec3 => [round(v[0], digits), round(v[1], digits), round(v[2], digits)];

export const v3 = (v: Vec3): Vector3 => new Vector3(v[0], v[1], v[2]);
export const toVec3 = (v: Vector3, digits = 3): Vec3 => [round(v.x, digits), round(v.y, digits), round(v.z, digits)];

export function quatFromEulerDeg(r: Vec3): Quaternion {
  return new Quaternion().setFromEuler(new Euler(r[0] * DEG2RAD, r[1] * DEG2RAD, r[2] * DEG2RAD, 'XYZ'));
}

export function eulerDegFromQuat(q: Quaternion): Vec3 {
  const e = new Euler().setFromQuaternion(q, 'XYZ');
  return [round(e.x * RAD2DEG, 3), round(e.y * RAD2DEG, 3), round(e.z * RAD2DEG, 3)];
}

/** Local → world matrix for something placed at `position` with Euler `rotation` (degrees). */
export function poseMatrix(position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Matrix4 {
  return new Matrix4().compose(v3(position), quatFromEulerDeg(rotation), new Vector3(1, 1, 1));
}

export function decomposePose(m: Matrix4): { position: Vec3; rotation: Vec3 } {
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  m.decompose(p, q, s);
  return { position: toVec3(p), rotation: eulerDegFromQuat(q) };
}

export function isFiniteVec3(v: unknown): v is Vec3 {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
