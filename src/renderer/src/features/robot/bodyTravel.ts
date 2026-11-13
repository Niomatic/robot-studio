import { Plane, Vector3, type Ray } from 'three';
import { RAD2DEG } from '@core/math';
import type { JointType } from '@core/types';

/**
 * Dragging a part by its body: how far its joint has to move so that the point that was
 * grabbed stays under the cursor. Degrees about the joint axis (right-hand rule) or mm
 * along it; null when the cursor says nothing about this joint (the lever is seen end-on).
 */

/** The part of `v` that is square to `axis`. */
const across = (v: Vector3, axis: Vector3): Vector3 => v.clone().addScaledVector(axis, -v.dot(axis));

/** How far along the line through `point` in `direction` the cursor's ray passes closest. */
function along(point: Vector3, direction: Vector3, cursor: Ray): number | null {
  const b = direction.dot(cursor.direction);
  const denominator = 1 - b * b;
  // The line points at the eye: sliding along it does not move it on the screen.
  if (denominator < 0.02) return null;
  const w = point.clone().sub(cursor.origin);
  return (b * cursor.direction.dot(w) - direction.dot(w)) / denominator;
}

export function grabTravel(type: JointType, anchor: Vector3, axis: Vector3, grabbed: Vector3, cursor: Ray): number | null {
  if (type === 'prismatic') return along(grabbed, axis, cursor);
  const arm = across(grabbed.clone().sub(anchor), axis);
  const radius = arm.length();
  // Grabbed on the axis itself: there is no lever to turn the joint by.
  if (radius < 1) return null;
  if (Math.abs(cursor.direction.dot(axis)) > 0.2) {
    // The joint's circle is seen from the front: follow the cursor around it.
    const hit = cursor.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(axis, grabbed), new Vector3());
    if (!hit) return null;
    const to = across(hit.sub(anchor), axis);
    return Math.atan2(axis.dot(arm.clone().cross(to)), arm.dot(to)) * RAD2DEG;
  }
  // Seen edge-on: the cursor pulls the point along the circle's tangent instead.
  const slid = along(grabbed, axis.clone().cross(arm).normalize(), cursor);
  return slid === null ? null : Math.max(-170, Math.min(170, (slid / radius) * RAD2DEG));
}

/** The same angle, written so that it continues from the last one instead of jumping across ±180°. */
export const continued = (degrees: number, last: number): number => degrees + 360 * Math.round((last - degrees) / 360);
