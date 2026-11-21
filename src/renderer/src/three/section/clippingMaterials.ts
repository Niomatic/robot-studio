import type { BufferGeometry, Material, Object3D, Plane, Raycaster, Vector3 } from 'three';

type Paint = Material | Material[];
type Raycast = Object3D['raycast'];

type Renderable = Object3D & { material: Paint; geometry: BufferGeometry };

interface Clipped {
  material: Paint;
  clippedMaterial: Paint;
  raycast: Raycast;
  clippedRaycast: Raycast;
}

export function renderable(object: Object3D): object is Renderable {
  const { material, geometry } = object as Partial<Renderable>;
  return !!material && !!geometry;
}

/** Three retains the positive side. Its intersection mode cuts only where all planes reject a point. */
export function isCut(point: Vector3, planes: readonly Plane[], intersection: boolean): boolean {
  const outside = (plane: Plane) => plane.distanceToPoint(point) < -1e-6;
  return intersection && planes.length > 0 ? planes.every(outside) : planes.some(outside);
}

/** Shared scene materials belong to every viewport. Only replace the bindings within this model. */
export class ClippingMaterials {
  private readonly materials = new Map<Material, Material>();
  private readonly objects = new Map<Renderable, Clipped>();
  private planes: Plane[] = [];
  private intersection = false;

  constructor(private readonly capDistance?: (ray: Raycaster) => number) {}

  setPlanes(planes: Plane[], intersection: boolean): void {
    this.planes = planes;
    this.intersection = intersection;
    for (const material of this.materials.values()) this.clip(material);
  }

  private clip(material: Material): void {
    material.clippingPlanes = this.planes;
    material.clipIntersection = this.intersection;
    material.clipShadows = true;
  }

  private clone(source: Material): Material {
    let copy = this.materials.get(source);
    if (!copy) {
      copy = source.clone();
      copy.defines = source.defines;
      copy.onBeforeCompile = source.onBeforeCompile;
      copy.customProgramCacheKey = source.customProgramCacheKey;
      this.clip(copy);
      this.materials.set(source, copy);
    }
    return copy;
  }

  sync(target: Object3D): void {
    const found = new Set<Renderable>();
    const used = new Set<Material>();
    target.traverse((object) => {
      if (!renderable(object)) return;
      found.add(object);
      const before = this.objects.get(object);
      const material = object.material === before?.clippedMaterial ? before.material : object.material;
      const raycast = object.raycast === before?.clippedRaycast ? before.raycast : object.raycast;
      if (Array.isArray(material)) material.forEach((item) => used.add(item));
      else used.add(material);
      if (before && object.material === before.clippedMaterial && object.raycast === before.clippedRaycast) return;

      const clippedMaterial = Array.isArray(material) ? material.map((item) => this.clone(item)) : this.clone(material);
      const clippedRaycast: Raycast = (ray, hits) => {
        const start = hits.length;
        raycast.call(object, ray, hits);
        if (hits.length === start) return;
        const limit = this.capDistance?.(ray) ?? Infinity;
        let keep = start;
        for (let i = start; i < hits.length; i++) {
          if (hits[i].distance <= limit + 0.0001 && !isCut(hits[i].point, this.planes, this.intersection)) hits[keep++] = hits[i];
        }
        hits.length = keep;
      };
      this.objects.set(object, { material, raycast, clippedMaterial, clippedRaycast });
      object.material = clippedMaterial;
      object.raycast = clippedRaycast;
    });
    for (const [object, clipped] of this.objects) {
      if (!found.has(object)) this.restore(object, clipped);
    }
    for (const [source, copy] of this.materials) {
      if (used.has(source)) continue;
      copy.dispose();
      this.materials.delete(source);
    }
  }

  private restore(object: Renderable, clipped: Clipped): void {
    if (object.material === clipped.clippedMaterial) object.material = clipped.material;
    if (object.raycast === clipped.clippedRaycast) object.raycast = clipped.raycast;
    this.objects.delete(object);
  }

  dispose(): void {
    for (const [object, clipped] of this.objects) this.restore(object, clipped);
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
}
