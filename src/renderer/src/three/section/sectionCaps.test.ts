import { expect, it } from 'vitest';
import { BoxGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector3 } from 'three';
import { ClippingMaterials } from './clippingMaterials';
import { SectionCaps } from './sectionCaps';

it('updates caps for moving instances and leaves annotated overlays unfilled', () => {
  const caps = new SectionCaps();
  const geometry = new BoxGeometry(2, 2, 2);
  const material = new MeshBasicMaterial();
  const batch = new InstancedMesh(geometry, material, 1);
  const overlay = new Group().add(new Mesh(geometry, material));
  overlay.userData.sectionCap = false;
  const target = new Group().add(batch, overlay);
  caps.configure([new Plane(new Vector3(1, 0, 0), 0)], false, true, '#db8450');
  caps.sync(target);
  const cap = caps.object.children[0] as Mesh;
  expect(cap.visible).toBe(true);
  expect(cap.geometry.drawRange.count).toBeGreaterThan(0);

  batch.setMatrixAt(0, new Matrix4().makeTranslation(10, 0, 0));
  batch.instanceMatrix.needsUpdate = true;
  caps.sync(target);
  expect(cap.visible).toBe(false);
  caps.dispose();
  expect(caps.object.children).toHaveLength(0);
});

it('draws one cap for coincident planes and none for a region with no cut', () => {
  const caps = new SectionCaps();
  const target = new Group().add(new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial()));
  const plane = new Plane(new Vector3(1, 0, 0), 0);
  caps.configure([plane, plane.clone()], false, true, '#db8450');
  caps.sync(target);
  expect(caps.object.children.filter((mesh) => mesh.visible)).toHaveLength(1);
  caps.configure([plane, plane.clone().negate()], true, true, '#db8450');
  caps.sync(target);
  expect(caps.object.children.filter((mesh) => mesh.visible)).toHaveLength(0);
});

it('blocks picking a surviving face behind an opaque cap', () => {
  const caps = new SectionCaps();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const body = new Mesh(new BoxGeometry(2, 2, 2), material);
  const target = new Group().add(body);
  const planes = [new Plane(new Vector3(1, 0, 0), 0)];
  const ray = new Raycaster(new Vector3(-5, 0, 0), new Vector3(1, 0, 0));
  const clipping = new ClippingMaterials((cast) => caps.hitDistance(cast));
  clipping.setPlanes(planes, false);
  clipping.sync(target);

  caps.configure(planes, false, true, '#db8450');
  caps.sync(target);
  expect(caps.hitDistance(ray)).toBeCloseTo(5);
  expect(ray.intersectObject(body)).toHaveLength(0);

  caps.configure(planes, false, false, '#db8450');
  expect(ray.intersectObject(body).map(({ point }) => point.x)).toEqual([1, 1]);
});
