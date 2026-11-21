import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, Matrix4, Mesh, MeshBasicMaterial } from 'three';
import type { InstancedMesh, InterleavedBufferAttribute, Intersection, Material, Object3D, Plane, Ray, Raycaster } from 'three';
import { isCut } from './clippingMaterials';
import { appendCap } from './sectionContours';

type Position = BufferAttribute | InterleavedBufferAttribute;

interface Stamp {
  geometry: BufferGeometry;
  position: Position;
  positionVersion: number;
  index: BufferAttribute | null;
  indexVersion: number;
  drawStart: number;
  drawCount: number;
  world: Matrix4;
  instanceVersion: number;
  instanceCount: number;
}

interface Piece {
  stamp: Stamp;
  triangles: (number[] | undefined)[];
}

interface Occlusion {
  ray: Ray;
  near: number;
  far: number;
  mask: number;
  distance: number;
}

function version(attribute: Position): number {
  return 'version' in attribute ? attribute.version : attribute.data.version;
}

function stampOf(mesh: Mesh, position: Position, instances?: InstancedMesh): Stamp {
  const { geometry, matrixWorld } = mesh;
  return {
    geometry,
    position,
    positionVersion: version(position),
    index: geometry.index,
    indexVersion: geometry.index?.version ?? -1,
    drawStart: geometry.drawRange.start,
    drawCount: geometry.drawRange.count,
    world: matrixWorld,
    instanceVersion: instances?.instanceMatrix.version ?? -1,
    instanceCount: instances?.count ?? 1,
  };
}

function same(before: Stamp, now: Stamp): boolean {
  return before.geometry === now.geometry && before.position === now.position && before.positionVersion === now.positionVersion
    && before.index === now.index && before.indexVersion === now.indexVersion && before.drawStart === now.drawStart && before.drawCount === now.drawCount
    && before.instanceVersion === now.instanceVersion && before.instanceCount === now.instanceCount && before.world.equals(now.world);
}

function solid(material: Material): boolean {
  return material.visible && material.depthWrite && !material.transparent;
}

function canCap(mesh: Mesh, target: Object3D): boolean {
  const { material } = mesh;
  if (!(Array.isArray(material) ? material.some(solid) : solid(material))) return false;
  for (let object: Object3D | null = mesh; object && object !== target.parent; object = object.parent) {
    if (object.userData.sectionCap === false) return false;
  }
  return true;
}

function layer(): Mesh<BufferGeometry, MeshBasicMaterial> {
  // A real face coplanar with the slice takes precedence over the visual cap.
  const material = new MeshBasicMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.frustumCulled = false;
  // The cap is a visualization of a cut; it has no CAD face or topology index to pick.
  mesh.raycast = () => {};
  mesh.visible = false;
  return mesh;
}

function distinctBoundaries(planes: Plane[], intersection: boolean): Plane[] {
  const distinct: Plane[] = [];
  for (const plane of planes) {
    if (distinct.some((other) => plane.equals(other))) continue;
    const opposite = plane.clone().negate();
    if (distinct.some((other) => opposite.equals(other))) {
      // Keeping either side of a complementary pair leaves no cut to cap.
      if (intersection) return [];
      continue;
    }
    distinct.push(plane);
  }
  return distinct;
}

/** One cap draw per plane; cache each mesh's contribution until its pose or geometry changes. */
export class SectionCaps {
  readonly object = new Group();
  private readonly layers: ReturnType<typeof layer>[] = [];
  private readonly pieces = new Map<Mesh, Piece>();
  private occlusion = new WeakMap<Raycaster, Occlusion>();
  private planes: Plane[] = [];
  private dirty = true;

  configure(planes: Plane[], intersection: boolean, visible: boolean, color: string): void {
    this.occlusion = new WeakMap();
    this.object.visible = visible;
    if (!visible) {
      this.pieces.clear();
      this.dirty = true;
      return;
    }
    const boundaries = distinctBoundaries(planes, intersection);
    if (boundaries.length !== this.planes.length || boundaries.some((plane, i) => !plane.equals(this.planes[i]))) {
      const retained = boundaries.map((plane) => this.planes.findIndex((old) => plane.equals(old)));
      for (const piece of this.pieces.values()) piece.triangles = retained.map((i) => piece.triangles[i]);
      this.planes = boundaries.map((plane) => plane.clone());
      this.dirty = true;
    }
    for (let i = 0; i < boundaries.length; i++) {
      let mesh = this.layers[i];
      if (!mesh) {
        mesh = this.layers[i] = layer();
        this.object.add(mesh);
      }
      mesh.material.color.set(color);
      // A corner cut exposes each plane only inside all the other discarded half-spaces.
      mesh.material.clippingPlanes = planes.flatMap((plane) => {
        if (plane.equals(boundaries[i])) return [];
        const other = intersection ? plane.clone().negate() : plane.clone();
        other.constant += 0.0001;
        return [other];
      });
    }
    this.layers.slice(boundaries.length).forEach((mesh) => { mesh.visible = false; });
  }

  sync(target: Object3D): void {
    if (!this.object.visible || !this.planes.length) return;
    const found = new Set<Mesh>();
    const matrix = new Matrix4();
    target.updateWorldMatrix(true, true);
    target.traverseVisible((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh || !canCap(mesh, target)) return;
      const position = mesh.geometry.getAttribute('position');
      if (!position) return;
      found.add(mesh);
      const instances = (mesh as InstancedMesh).isInstancedMesh ? mesh as InstancedMesh : undefined;
      const stamp = stampOf(mesh, position, instances);
      const existing = this.pieces.get(mesh);
      const previous = existing && same(existing.stamp, stamp) ? existing.triangles : [];
      const missing = this.planes.flatMap((_, i) => previous[i] ? [] : [i]);
      if (!missing.length) return;
      const triangles = this.planes.map((_, i) => previous[i] ?? []);
      for (let n = 0; n < stamp.instanceCount; n++) {
        if (instances) instances.getMatrixAt(n, matrix).premultiply(mesh.matrixWorld);
        else matrix.copy(mesh.matrixWorld);
        for (const i of missing) appendCap(mesh.geometry, matrix, this.planes[i], triangles[i]);
      }
      this.pieces.set(mesh, { stamp: { ...stamp, world: stamp.world.clone() }, triangles });
      this.dirty = true;
    });
    for (const mesh of this.pieces.keys()) {
      if (found.has(mesh)) continue;
      this.pieces.delete(mesh);
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.occlusion = new WeakMap();
    this.planes.forEach((_plane, i) => this.write(i));
    this.dirty = false;
  }

  private write(index: number): void {
    const mesh = this.layers[index];
    let size = 0;
    for (const { triangles } of this.pieces.values()) size += triangles[index]!.length;
    mesh.visible = size > 0;
    if (!size) return;
    let position = mesh.geometry.getAttribute('position') as BufferAttribute | undefined;
    if (!position || position.array.length < size) {
      mesh.geometry.dispose();
      mesh.geometry = new BufferGeometry();
      const room = 2 ** Math.ceil(Math.log2(size / 3));
      position = new BufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage);
      mesh.geometry.setAttribute('position', position);
    }
    let offset = 0;
    for (const { triangles } of this.pieces.values()) {
      const piece = triangles[index]!;
      position.array.set(piece, offset);
      offset += piece.length;
    }
    mesh.geometry.setDrawRange(0, size / 3);
    mesh.geometry.boundingSphere = null;
    position.needsUpdate = true;
  }

  /** A synthetic cap blocks selection without exposing a fake CAD face. */
  hitDistance(raycaster: Raycaster): number {
    if (!this.object.visible) return Infinity;
    const { ray, near, far, layers } = raycaster;
    const cached = this.occlusion.get(raycaster);
    if (cached && cached.near === near && cached.far === far && cached.mask === layers.mask && cached.ray.equals(ray)) return cached.distance;
    let distance = Infinity;
    for (const mesh of this.layers) {
      if (!mesh.visible || !layers.test(mesh.layers)) continue;
      const hits: Intersection[] = [];
      Mesh.prototype.raycast.call(mesh, raycaster, hits);
      const planes = mesh.material.clippingPlanes ?? [];
      for (const hit of hits) {
        if (hit.distance < distance && !isCut(hit.point, planes, false)) distance = hit.distance;
      }
    }
    this.occlusion.set(raycaster, { ray: ray.clone(), near, far, mask: layers.mask, distance });
    return distance;
  }

  dispose(): void {
    for (const mesh of this.layers) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.layers.length = 0;
    this.planes = [];
    this.pieces.clear();
    this.occlusion = new WeakMap();
    this.object.clear();
    this.dirty = true;
  }
}
