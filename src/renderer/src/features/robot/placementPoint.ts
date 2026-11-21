import { Camera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { roundVec } from '@core/math';

/** Keeps the part under the pointer in every projection, at the depth of the orbit target. */
export function placementPoint(camera: Camera, target: Vector3, x: number, y: number, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, offset: Vector3) {
  const u = (x - rect.left) / rect.width, v = (y - rect.top) / rect.height;
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
  camera.updateMatrixWorld();
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(u * 2 - 1, 1 - v * 2), camera);
  const plane = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), target);
  const hit = raycaster.ray.intersectPlane(plane, new Vector3());
  return hit ? roundVec(hit.sub(offset).toArray()) : null;
}
