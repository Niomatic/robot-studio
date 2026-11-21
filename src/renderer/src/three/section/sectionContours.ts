import { Box3, Matrix4, Plane, Vector2, Vector3, type BufferGeometry } from 'three';
import { SectionRings, triangulateRings } from './sectionRings';

const EPS = 0.00001;

/** Intersect a displayed mesh (or one instance) with a world plane and append its cap triangles. */
export function appendCap(geometry: BufferGeometry, matrix: Matrix4, worldPlane: Plane, out: number[]): void {
  const positions = geometry.getAttribute('position');
  if (!positions?.count) return;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  if (box.isEmpty() || !worldPlane.intersectsBox(new Box3().copy(box).applyMatrix4(matrix))) return;

  const plane = worldPlane.clone().applyMatrix4(new Matrix4().copy(matrix).invert());
  const { normal } = plane;
  const middle = plane.distanceToPoint(box.getCenter(new Vector3()));
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const reach = Math.abs(normal.x * half.x) + Math.abs(normal.y * half.y) + Math.abs(normal.z * half.z);
  if (Math.abs(middle) >= reach - EPS) return;

  const u = new Vector3(0, 0, Math.abs(normal.z) < 0.9 ? 1 : 0);
  if (!u.z) u.set(0, 1, 0);
  u.cross(normal).normalize();
  const v = new Vector3().crossVectors(normal, u);
  const triangle = [new Vector3(), new Vector3(), new Vector3()];
  const distance = [0, 0, 0];
  const rings = new SectionRings();
  const index = geometry.index;
  const end = Math.min(index?.count ?? positions.count, geometry.drawRange.start + geometry.drawRange.count);

  for (let offset = geometry.drawRange.start; offset + 2 < end; offset += 3) {
    for (let j = 0; j < 3; j++) {
      triangle[j].fromBufferAttribute(positions, index ? index.getX(offset + j) : offset + j);
      // Sample a hair into the solid so a plane on a tessellation vertex still gives two crossings.
      distance[j] = plane.distanceToPoint(triangle[j]) - EPS;
    }
    const firstSide = distance[0] > 0;
    if ((distance[1] > 0) === firstSide && (distance[2] > 0) === firstSide) continue;
    let start: Vector2 | undefined, finish: Vector2 | undefined;
    for (let j = 0; j < 3; j++) {
      const next = (j + 1) % 3;
      if ((distance[j] > 0) === (distance[next] > 0)) continue;
      const t = distance[j] / (distance[j] - distance[next]);
      const a = triangle[j], b = triangle[next];
      const x = a.dot(u) * (1 - t) + b.dot(u) * t;
      const y = a.dot(v) * (1 - t) + b.dot(v) * t;
      if (distance[j] > 0) start = new Vector2(x, y);
      else finish = new Vector2(x, y);
    }
    if (start && finish) rings.add(start, finish);
  }

  const origin = plane.coplanarPoint(new Vector3());
  const point = new Vector3();
  triangulateRings(rings.rings(), ({ x, y }) => {
    point.copy(origin).addScaledVector(u, x).addScaledVector(v, y).applyMatrix4(matrix);
    out.push(point.x, point.y, point.z);
  });
}
