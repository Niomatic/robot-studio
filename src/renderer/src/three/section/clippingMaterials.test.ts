import { describe, expect, it } from 'vitest';
import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector3 } from 'three';
import { ClippingMaterials, isCut } from './clippingMaterials';

describe('section clipping bindings', () => {
  it('clips only scoped meshes and their ray hits, then restores original bindings', () => {
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const geometry = new BoxGeometry(2, 2, 2);
    const body = new Mesh(geometry, material);
    const helper = new Mesh(geometry, material);
    const model = new Group().add(body);
    const raycast = body.raycast;
    const clipping = new ClippingMaterials();
    const planes = [new Plane(new Vector3(-1, 0, 0), 0)];
    clipping.setPlanes(planes, false);
    clipping.sync(model);
    expect(body.material.clippingPlanes).toBe(planes);
    expect(helper.material.clippingPlanes).toBeNull();
    const ray = new Raycaster(new Vector3(5, 0, 0), new Vector3(-1, 0, 0));
    expect(ray.intersectObject(body).map(({ point }) => point.x)).toEqual([-1, -1]);

    body.material = material;
    clipping.sync(model);
    expect(body.material.clippingPlanes).toBe(planes);
    clipping.dispose();
    expect(body.material).toBe(material);
    expect(body.raycast).toBe(raycast);
    expect(ray.intersectObject(body).map(({ point }) => point.x)).toEqual([1, 1, -1, -1]);
  });

  it('uses the same half-space rules for ordinary and corner cuts', () => {
    const planes = [new Plane(new Vector3(1, 0, 0), 0), new Plane(new Vector3(0, 1, 0), 0)];
    expect(isCut(new Vector3(-1, 1, 0), planes, false)).toBe(true);
    expect(isCut(new Vector3(-1, 1, 0), planes, true)).toBe(false);
    expect(isCut(new Vector3(-1, -1, 0), planes, true)).toBe(true);
  });
});
