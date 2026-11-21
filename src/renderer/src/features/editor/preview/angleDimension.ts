import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';
import { DEG2RAD, RAD2DEG, v3 } from '@core/math';
import type { Feature } from '@core/solid';
import type { Bounds } from '@core/types';
import { profileRing } from '../sketch/modelProfile';
import { axisDrag } from './dimensionProjection';
import { snapDimension } from './dimensionSnap';

export type AngularFeature = Extract<Feature, { op: 'rotate' | 'revolve' }>;
export interface AngleFrame { center: Vector3; axis: Vector3; spoke: Vector3 }

export function angleFrame(feature: AngularFeature, stock?: Bounds): AngleFrame | null {
  if (feature.op === 'revolve') {
    const ring = profileRing(feature.sketch);
    if (!ring.length) return null;
    const rim = ring.reduce((a, b) => Math.abs(a[0]) >= Math.abs(b[0]) ? a : b);
    if (!rim[0]) return null;
    return { center: new Vector3(0, 0, rim[1]), axis: new Vector3(0, 0, 1), spoke: new Vector3(rim[0] * 1.12, 0, 0) };
  }
  if (!stock) return null;
  const axis = v3(feature.axis ?? [0, 0, 1]);
  if (axis.lengthSq() < 1e-12) return null;
  axis.normalize();
  const pivot = v3(feature.about ?? [0, 0, 0]), mid = v3(stock.min).lerp(v3(stock.max), .5);
  const center = pivot.clone().addScaledVector(axis, mid.clone().sub(pivot).dot(axis));
  const spoke = mid.clone().sub(center);
  if (spoke.lengthSq() < 1e-12) {
    if (Math.abs(axis.x) < .8) spoke.set(1, 0, 0);
    else spoke.set(0, 1, 0);
    spoke.addScaledVector(axis, -spoke.dot(axis));
  }
  let radius = 0;
  for (const x of [stock.min[0], stock.max[0]]) for (const y of [stock.min[1], stock.max[1]]) for (const z of [stock.min[2], stock.max[2]]) {
    const delta = new Vector3(x, y, z).sub(center);
    radius = Math.max(radius, delta.addScaledVector(axis, -delta.dot(axis)).length());
  }
  return { axis, center, spoke: spoke.setLength(Math.max(.1, radius) * 1.06) };
}

export const anglePoint = (frame: AngleFrame, degrees: number, fraction = 1) =>
  frame.spoke.clone().multiplyScalar(fraction).applyAxisAngle(frame.axis, degrees * DEG2RAD).add(frame.center);

export function fittedAngle(op: AngularFeature['op'], value: number, pitch: number) {
  const angle = snapDimension(value, pitch);
  return op === 'rotate' ? angle : Math.max(pitch || .01, Math.min(360, angle));
}

/** Return successive angle increments, including passage through 0° and across the ±180° branch cut. */
export function angularDrag(camera: Camera, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, frame: AngleFrame,
  angle: number, x: number, y: number, mmPerPixel: number) {
  const { axis, center, spoke } = frame;
  const sight = center.clone().sub(camera.position).normalize();
  if (Math.abs(sight.dot(axis)) < .1) {
    const tip = anglePoint(frame, angle), tangent = axis.clone().cross(tip.clone().sub(center)).normalize();
    const travel = axisDrag(camera, rect, tip, tangent, x, y, mmPerPixel);
    let previous = 0;
    return (x: number, y: number) => {
      const current = travel(x, y) * RAD2DEG / spoke.length(), increment = current - previous;
      previous = current;
      return increment;
    };
  }
  const plane = new Plane().setFromNormalAndCoplanarPoint(axis, center);
  const ray = new Raycaster(), ndc = new Vector2();
  function radial(x: number, y: number) {
    ndc.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
    ray.setFromCamera(ndc, camera);
    const point = ray.ray.intersectPlane(plane, new Vector3())?.sub(center);
    return point && point.length() > spoke.length() * .05 ? point.normalize() : null;
  }
  let previous = radial(x, y);
  return (x: number, y: number) => {
    const current = radial(x, y);
    const increment = current && previous ? Math.atan2(axis.dot(previous.clone().cross(current)), previous.dot(current)) * RAD2DEG : 0;
    previous = current;
    return increment;
  };
}
