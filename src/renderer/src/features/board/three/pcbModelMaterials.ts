import { Box3, BufferGeometry, Color, Group, Material, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { geometryBounds } from '@core/geometry';
import { poseMatrix } from '@core/math';
import type { PcbFootprintModel } from '@core/pcbFootprint';
import { PCB_MODEL_ASSETS, pcbModelAsset } from '@core/pcbModelAssets';
import type { ModuleDef } from '@core/types';

export interface ModelMaterialSource { authored: boolean; metalness?: number; roughness?: number; substrateColor?: string }
export interface PreparedPcbModel {
  scene: Group;
  materials: Map<Material, Material>;
  sourceDraws: number;
  draws: number;
  dispose(): void;
}

/** A declared PCB color applies only when the source envelope is exactly that substrate. */
export function pcbEnvelopeColor(def: ModuleDef | undefined, model: PcbFootprintModel): string | undefined {
  if (!def || !Object.hasOwn(PCB_MODEL_ASSETS, model.assetId)) return;
  const asset = pcbModelAsset(model.assetId);
  if (asset.accuracy !== 'dimensioned-envelope') return;
  const gap = def.specs.carrier_gap_mm ?? 0;
  if (typeof gap !== 'number' || !Number.isFinite(gap)) return;
  const bounds = new Box3(new Vector3(...asset.bounds.min), new Vector3(...asset.bounds.max)).applyMatrix4(poseMatrix(model.offset, model.rotation));
  // The explicit carrier gap seats the module; catalog primitive coordinates start at its own PCB.
  bounds.translate(new Vector3(0, 0, -gap));
  const matches = def.geometry.primitives.filter((primitive) => {
    if (primitive.material !== 'pcb' || !primitive.color) return false;
    const expected = geometryBounds({ primitives: [primitive] });
    return [0, 1, 2].every((axis) => Math.abs(expected.min[axis] - bounds.min.getComponent(axis)) < 1e-6 && Math.abs(expected.max[axis] - bounds.max.getComponent(axis)) < 1e-6);
  });
  return matches.length === 1 ? matches[0].color : undefined;
}

/** Display finishes fill missing STEP/GLB PBR data; source colors and textures remain authoritative. */
function finish(original: Material, source: ModelMaterialSource, names: string[]) {
  const material = original.clone();
  if (!(material instanceof MeshStandardMaterial)) return material;
  if (!source.authored) {
    // An uncolored envelope stays visibly technical; it does not gain fictional component detail.
    material.color.set(source.substrateColor ?? '#85949f'); material.metalness = .03; material.roughness = source.substrateColor ? .5 : .66;
    return material;
  }
  const { r, g, b } = material.color, max = Math.max(r, g, b), min = Math.min(r, g, b);
  const board = names.length > 0 && names.every((name) => /\bboard(?:\b|[_\d])|pcb|substrate/i.test(name));
  const gold = r > b * 1.4 && g > b * 1.2 && min > .025 && max > .2;
  const metal = !board && !material.map && (gold || max > .35 && max - min < .2);
  material.metalness = source.metalness ?? (metal ? .72 : .025);
  material.roughness = source.roughness ?? (metal ? .31 : board ? .5 : .62);
  return material;
}

/** CAD faces are static: merge their transformed triangles per material once, never per frame. */
export function preparePcbModel(source: Object3D, materialSource: (material: Material) => ModelMaterialSource): PreparedPcbModel {
  const clone = source.clone(true), scene = new Group(), materials = new Map<Material, Material>();
  const contexts = new Map<Material, string[]>(), batches = new Map<Material, BufferGeometry[]>(), buffers = new Set<BufferGeometry>();
  let sourceDraws = 0;
  clone.updateMatrixWorld(true);
  clone.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      const names = contexts.get(material) ?? [];
      names.push(object.name || object.parent?.name || ''); contexts.set(material, names);
    }
  });
  const own = (original: Material) => {
    if (!materials.has(original)) materials.set(original, finish(original, materialSource(original), contexts.get(original) ?? []));
    return materials.get(original)!;
  };
  const mesh = (geometry: BufferGeometry, material: Material | Material[]) => {
    buffers.add(geometry);
    const result = new Mesh(geometry, material); result.castShadow = true; result.receiveShadow = true; scene.add(result);
  };
  clone.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    sourceDraws += Array.isArray(object.material) ? object.geometry.groups.length : 1;
    const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
    if (Array.isArray(object.material)) { mesh(geometry, object.material.map(own)); return; }
    const material = own(object.material), group = batches.get(material) ?? [];
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    group.push(flat); batches.set(material, group);
  });
  for (const [material, geometries] of batches) {
    if (geometries.length === 1) { mesh(geometries[0], material); continue; }
    // Keep heterogeneous attributes intact if a future source cannot share a batch.
    const first = geometries[0];
    const compatible = geometries.every((geometry) => Object.keys(geometry.attributes).length === Object.keys(first.attributes).length && Object.keys(first.attributes).every((key) => {
      const a = first.getAttribute(key), b = geometry.getAttribute(key);
      return b && a.itemSize === b.itemSize && a.normalized === b.normalized && a.array.constructor === b.array.constructor;
    }));
    const merged = compatible ? mergeGeometries(geometries, false) : null;
    if (merged) { geometries.forEach((geometry) => geometry.dispose()); mesh(merged, material); }
    else geometries.forEach((geometry) => mesh(geometry, material));
  }
  scene.updateMatrixWorld(true);
  const draws = scene.children.reduce((count, object) => count + (object instanceof Mesh && Array.isArray(object.material) ? object.geometry.groups.length : 1), 0);
  return { scene, materials, sourceDraws, draws, dispose() { buffers.forEach((geometry) => geometry.dispose()); materials.forEach((material) => material.dispose()); } };
}

export function selectPcbModel(model: PreparedPcbModel, selected: boolean) {
  for (const [original, material] of model.materials) {
    if (!(original instanceof MeshStandardMaterial) || !(material instanceof MeshStandardMaterial)) continue;
    material.emissive.copy(original.emissive);
    material.emissiveIntensity = original.emissiveIntensity;
    if (selected) { material.emissive.add(new Color('#315e9c')); material.emissiveIntensity = Math.max(.3, original.emissiveIntensity); }
  }
}
