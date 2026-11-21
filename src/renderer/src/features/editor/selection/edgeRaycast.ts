import { LineSegments, Mesh, PerspectiveCamera, Raycaster, Vector3, type Intersection } from 'three';

/** Give CAD edges a fixed pixel target and reject candidates behind the nearest material. */
export function edgeRaycast(occluder: Mesh, height: number, pixels: number, favorRim = false) {
  return function (this: LineSegments, ray: Raycaster, hits: Intersection[]) {
    if (!(ray.camera instanceof PerspectiveCamera) || !height) return;
    const camera = ray.camera;
    const center = occluder.geometry.boundingSphere?.center ?? occluder.position;
    const mmPerPixel = 2 * camera.position.distanceTo(center) * Math.tan(camera.fov * Math.PI / 360) / height;
    const threshold = ray.params.Line.threshold;
    const candidates: Intersection[] = [];
    try {
      ray.params.Line.threshold = pixels * mmPerPixel;
      LineSegments.prototype.raycast.call(this, ray, candidates);
    } finally { ray.params.Line.threshold = threshold; }
    candidates.sort((a, b) => ray.ray.distanceSqToPoint(a.point) - ray.ray.distanceSqToPoint(b.point) || a.distance - b.distance);
    for (const candidate of candidates) {
      const toward = new Vector3().subVectors(candidate.point, camera.position);
      const along = toward.length();
      const sight = new Raycaster(camera.position, toward.normalize(), 0, Math.max(0, along - mmPerPixel * 0.25));
      if (sight.intersectObject(occluder, false).length) continue;
      // A rim and its adjacent support face meet at the same depth.
      if (favorRim) candidate.distance = Math.max(0, candidate.distance - pixels * mmPerPixel);
      hits.push(candidate);
      return;
    }
  };
}
