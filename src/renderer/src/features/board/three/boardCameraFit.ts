import { Vector3 } from 'three';
import type { Bounds } from '@core/types';

export type Pcb3DView = 'isometric' | 'top' | 'bottom';

/** Fit every bounds corner in perspective, including its individual depth, with 10% clear space. */
export function fitBoardCamera(bounds: Bounds, view: Pcb3DView, verticalFov: number, aspect: number) {
  const target = new Vector3(...bounds.min).add(new Vector3(...bounds.max)).multiplyScalar(0.5);
  // The tiny pole tilt matches Z-up OrbitControls without a singular look-at basis.
  const direction = (view === 'top' ? new Vector3(0, -0.000001, 1) : view === 'bottom' ? new Vector3(0, -0.000001, -1) : new Vector3(1, -1.3, 0.95)).normalize();
  const right = new Vector3(0, 0, 1).cross(direction).normalize(), up = direction.clone().cross(right).normalize();
  const fov = Number.isFinite(verticalFov) && verticalFov > 0 && verticalFov < 180 ? verticalFov : 38;
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const tanY = Math.tan(fov * Math.PI / 360), tanX = tanY * ratio;
  let distance = 4, front = -Infinity, back = Infinity;
  for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
    const offset = new Vector3(x, y, z).sub(target), depth = offset.dot(direction);
    distance = Math.max(distance, depth + 1.1 * Math.max(Math.abs(offset.dot(right)) / tanX, Math.abs(offset.dot(up)) / tanY));
    front = Math.max(front, depth); back = Math.min(back, depth);
  }
  distance = Math.max(distance, front + 0.1);
  const near = Math.max(0.0001, (distance - front) * 0.1), far = Math.max(1, (distance - back) * 1.1);
  return { position: target.clone().addScaledVector(direction, distance), target, near, far };
}

/**
 * Near and far planes for a camera this far from the middle of what it shows, everything within `radius`: all of it
 * between the planes however far it is zoomed, the near plane as far out as it can be for the depth buffer's sake.
 * The floor under the board reaches some 2.5 times as far as the board itself.
 */
export function clipPlanes(distance: number, radius: number): { near: number; far: number } {
  const reach = Math.max(1, radius) * 3, far = Math.max(1, distance + reach);
  const near = Math.max(0.01, distance - reach > 0 ? (distance - reach) * 0.9 : Math.min(distance * 0.05, 1));
  return { near: Math.min(near, far / 10), far };
}
