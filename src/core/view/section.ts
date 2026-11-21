import { Plane, Quaternion, Vector3 } from 'three';
import { eulerDegFromQuat, quatFromEulerDeg, v3 } from '../math';
import type { Bounds, Vec3 } from '../types';

const AXES = {
  x: new Vector3(1, 0, 0),
  y: new Vector3(0, 1, 0),
  z: new Vector3(0, 0, 1),
};

export interface SectionReference {
  origin: Vec3;
  normal: Vec3;
}

export interface SectionPlane {
  axis: keyof typeof AXES;
  offset: number;
  rotation: Vec3;
  flipped: boolean;
  reference?: SectionReference;
}

export interface SectionView {
  enabled: boolean;
  planes: SectionPlane[];
  activeIndex: number;
  showCap: boolean;
  showPlane: boolean;
  offsetMethod: 'section' | 'preset';
  mode: 'planar' | 'corner';
}

export function defaultSectionPlane(axis: SectionPlane['axis'] = 'x'): SectionPlane {
  return { axis, offset: 0, rotation: [0, 0, 0], flipped: false };
}

export function defaultSectionView(): SectionView {
  return { enabled: false, planes: [{ ...defaultSectionPlane(), flipped: true }], activeIndex: 0, showCap: true, showPlane: true, offsetMethod: 'section', mode: 'planar' };
}

function referenceNormal(plane: SectionPlane) {
  return plane.reference ? v3(plane.reference.normal).normalize() : AXES[plane.axis];
}

function referenceRotation(plane: SectionPlane) {
  return new Quaternion().setFromUnitVectors(AXES.z, referenceNormal(plane));
}

export function sectionRotation(plane: SectionPlane, orientation: Quaternion): Vec3 {
  return eulerDegFromQuat(orientation.clone().multiply(referenceRotation(plane).invert()));
}

export function sectionFrame(plane: SectionPlane, bounds: Bounds, offsetMethod: SectionView['offsetMethod']) {
  const orientation = quatFromEulerDeg(plane.rotation).multiply(referenceRotation(plane));
  const normal = AXES.z.clone().applyQuaternion(orientation).normalize();
  const offsetDirection = offsetMethod === 'section' ? normal : referenceNormal(plane);
  const min = v3(bounds.min), max = v3(bounds.max);
  const center = min.clone().lerp(max, 0.5);
  const anchor = plane.reference ? v3(plane.reference.origin) : center;
  const origin = anchor.clone().addScaledVector(offsetDirection, plane.offset);
  const keep = normal.clone().multiplyScalar(plane.flipped ? -1 : 1);
  const clipping = new Plane().setFromNormalAndCoplanarPoint(keep, origin);
  const size = Math.max(1, min.distanceTo(max) * 1.05);
  const half = max.sub(min).multiplyScalar(0.5);
  const advance = normal.dot(offsetDirection);
  // A reference direction parallel to the cut slides its guide inside the same plane.
  const rangeDirection = Math.abs(advance) < 0.001 ? offsetDirection : normal;
  const rangeScale = rangeDirection === offsetDirection ? 1 : advance;
  const reach = half.dot(new Vector3(Math.abs(rangeDirection.x), Math.abs(rangeDirection.y), Math.abs(rangeDirection.z)));
  const span = Math.max(1, reach * 1.12 / Math.abs(rangeScale));
  const middle = center.clone().sub(anchor).dot(rangeDirection) / rangeScale;
  return { orientation, clipping, origin, offsetDirection, size, offsetRange: [Math.min(middle - span, 0, plane.offset), Math.max(middle + span, 0, plane.offset)] as const };
}
