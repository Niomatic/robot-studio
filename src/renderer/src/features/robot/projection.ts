import { OrthographicCamera, PerspectiveCamera, type Camera, type Vector3 } from 'three';
import { DEG2RAD } from '@core/math';
import type { ViewProjection } from '@core/robotView';

/**
 * The two projections of the 3D view (brief 135). Where the camera is, is always told the
 * way a perspective camera tells it — a direction and a distance from what is looked at —
 * so a view can be kept, framed and handed from one projection to the other without a jump:
 * a parallel camera turns the distance into its zoom.
 */

/** The view's field of view in perspective (degrees, top to bottom). */
export const FOV = 38;
const HALF = Math.tan((FOV * DEG2RAD) / 2);
/** A parallel camera stands this far back (mm): nothing of a robot is ever behind it, so nothing is cut off or missed by a click. */
const BACK = 20000;

export type ViewCamera = PerspectiveCamera | OrthographicCamera;

export const isParallel = (camera: Camera): camera is OrthographicCamera => (camera as OrthographicCamera).isOrthographicCamera === true;

/** A camera of that projection for a view of this size (px). A parallel one measures in pixels: its zoom is pixels per millimetre. */
export function makeCamera(projection: ViewProjection, width: number, height: number): ViewCamera {
  const camera = projection === 'isometric' ? new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 100000) : new PerspectiveCamera(FOV, width / height, 1, 100000);
  camera.up.set(0, 0, 1);
  return camera;
}

/** How far from `target` a perspective camera would stand to draw what is there as large as `camera` does. `height`: the view's, px. */
export function standoff(camera: Camera, target: Vector3, height: number): number {
  return isParallel(camera) ? height / (2 * camera.zoom * HALF) : camera.position.distanceTo(target);
}

/** Stands `camera` so that it sees `target` from `direction` (a unit vector, from the target to the camera) as large as a perspective camera `distance` away would draw it. */
export function standAt(camera: Camera, target: Vector3, direction: Vector3, distance: number, height: number): void {
  if (!isParallel(camera)) {
    camera.position.copy(target).addScaledVector(direction, distance);
    return;
  }
  camera.zoom = height / (2 * distance * HALF);
  camera.position.copy(target).addScaledVector(direction, BACK);
  camera.updateProjectionMatrix();
}
