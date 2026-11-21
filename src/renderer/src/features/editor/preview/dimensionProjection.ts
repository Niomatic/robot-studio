import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';

type ScreenRect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** The drag plane contains the dimension axis and faces the camera as much as possible. */
export function axisDrag(camera: Camera, rect: ScreenRect, tip: Vector3, axis: Vector3, x: number, y: number, mmPerPixel: number) {
  const sight = tip.clone().sub(camera.position).normalize();
  const normal = sight.addScaledVector(axis, -sight.dot(axis));
  // Seen end-on, the axis projects to a point. Vertical dragging still gives a usable depth control.
  if (normal.lengthSq() < .015) return (_x: number, nextY: number) => (y - nextY) * mmPerPixel;
  const plane = new Plane().setFromNormalAndCoplanarPoint(normal.normalize(), tip);
  const ray = new Raycaster(), ndc = new Vector2(), hit = new Vector3();
  function coordinate(clientX: number, clientY: number) {
    ndc.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit)?.dot(axis);
  }
  const initial = coordinate(x, y);
  return (nextX: number, nextY: number) => (coordinate(nextX, nextY) ?? initial ?? 0) - (initial ?? 0);
}
