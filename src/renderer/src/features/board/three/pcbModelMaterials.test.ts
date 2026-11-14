import { readFileSync } from 'node:fs';
import { Box3, BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, Material, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { ADAFRUIT_MPU6050_3886, ADAFRUIT_PCA9685_815, ESP32_DEVKITC_32UE, POLOLU_D24V50F5, RASPBERRY_PI_ZERO_2W } from '@core/catalog/pcbModules';
import { COLOR } from '@core/catalog/helpers';
import type { PcbFootprintModel } from '@core/pcbFootprint';
import type { ModuleDef } from '@core/types';
import { pcbEnvelopeColor, preparePcbModel, selectPcbModel } from './pcbModelMaterials';

const triangles = (scene: Group) => {
  let count = 0;
  scene.traverse((object) => { if (object instanceof Mesh) count += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3; });
  return count;
};

it('batches CAD faces without changing world bounds, triangles, source colors or borrowed resources', () => {
  const source = new Group(), nested = new Group(), texture = new Texture();
  const original = new MeshStandardMaterial({ color: '#2c6e48', metalness: 1, roughness: 1, map: texture });
  const geometry = new BoxGeometry(2, 3, 4), first = new Mesh(geometry, original), second = new Mesh(geometry, original);
  nested.position.set(3, -7, 2); nested.rotation.z = .4; nested.scale.set(1.2, .8, 1.3); first.position.set(4, 1, 9); second.position.set(-5, 2, 1);
  nested.add(first, second); source.add(nested); source.updateMatrixWorld(true);
  const sourcePositions = Array.from(geometry.getAttribute('position').array), bounds = new Box3().setFromObject(source);
  const prepared = preparePcbModel(source, () => ({ authored: true }));
  expect(prepared.sourceDraws).toBe(2); expect(prepared.draws).toBe(1);
  expect(new Box3().setFromObject(prepared.scene).min.distanceTo(bounds.min)).toBeLessThan(.00001);
  expect(new Box3().setFromObject(prepared.scene).max.distanceTo(bounds.max)).toBeLessThan(.00001);
  expect(triangles(prepared.scene)).toBe(triangles(source));
  const material = prepared.materials.get(original) as MeshStandardMaterial;
  expect(material).not.toBe(original); expect(material.color.equals(original.color)).toBe(true); expect(material.map).toBe(texture);
  expect(material.metalness).toBeLessThan(.1); expect(original.metalness).toBe(1);
  expect(Array.from(geometry.getAttribute('position').array)).toEqual(sourcePositions);
  const another = preparePcbModel(source, () => ({ authored: true }));
  expect(another.materials.get(original)).not.toBe(material);
  expect((another.scene.children[0] as Mesh).geometry).not.toBe((prepared.scene.children[0] as Mesh).geometry);
  const disposeGeometry = vi.fn(), disposeMaterial = vi.fn(), disposeSource = vi.fn(), disposeTexture = vi.fn();
  (prepared.scene.children[0] as Mesh).geometry.addEventListener('dispose', disposeGeometry); material.addEventListener('dispose', disposeMaterial);
  geometry.addEventListener('dispose', disposeSource); texture.addEventListener('dispose', disposeTexture);
  prepared.dispose();
  expect(disposeGeometry).toHaveBeenCalledOnce(); expect(disposeMaterial).toHaveBeenCalledOnce(); expect(disposeSource).not.toHaveBeenCalled(); expect(disposeTexture).not.toHaveBeenCalled();
  another.dispose(); geometry.dispose(); original.dispose(); texture.dispose();
});

it('uses source finishes when present and treats uncolored envelopes as technical geometry', () => {
  const source = new Group(), material = new MeshStandardMaterial({ color: '#d5b978', metalness: 1, roughness: 1 });
  const mesh = new Mesh(new BoxGeometry(), material); source.add(mesh);
  const authored = preparePcbModel(source, () => ({ authored: true, metalness: .17, roughness: .77, substrateColor: COLOR.pcbBlack }));
  const explicit = authored.materials.get(material) as MeshStandardMaterial;
  expect(explicit.metalness).toBe(.17); expect(explicit.roughness).toBe(.77); expect(explicit.color.equals(material.color)).toBe(true);
  const envelope = preparePcbModel(source, () => ({ authored: false })), neutral = envelope.materials.get(material) as MeshStandardMaterial;
  expect(neutral.color.equals(new Color('#85949f'))).toBe(true); expect(neutral.metalness).toBeLessThan(.1); expect(neutral.opacity).toBe(1);
  material.emissive.set('#010203'); material.emissiveIntensity = .7;
  selectPcbModel(authored, true); expect(explicit.emissive.equals(material.emissive)).toBe(false);
  selectPcbModel(authored, false); expect(explicit.emissive.equals(material.emissive)).toBe(true); expect(explicit.emissiveIntensity).toBe(.7);
  expect(material.color.getHex()).toBe(new Color('#d5b978').getHex());
  authored.dispose(); envelope.dispose(); mesh.geometry.dispose(); material.dispose();
});

const firstModel = (def: ModuleDef) => def.footprint!.models![0];
it('matches only a uniquely declared PCB substrate and accounts for the explicit seating frame', () => {
  expect(pcbEnvelopeColor(ESP32_DEVKITC_32UE, firstModel(ESP32_DEVKITC_32UE))).toBe(COLOR.pcbBlack);
  expect(pcbEnvelopeColor(RASPBERRY_PI_ZERO_2W, firstModel(RASPBERRY_PI_ZERO_2W))).toBe(COLOR.pcbGreen);
  expect(pcbEnvelopeColor(ADAFRUIT_MPU6050_3886, firstModel(ADAFRUIT_MPU6050_3886))).toBeUndefined();
  expect(pcbEnvelopeColor(POLOLU_D24V50F5, firstModel(POLOLU_D24V50F5))).toBeUndefined();
  expect(pcbEnvelopeColor(ADAFRUIT_PCA9685_815, firstModel(ADAFRUIT_PCA9685_815))).toBeUndefined();
  const ambiguous = structuredClone(ESP32_DEVKITC_32UE), pcb = ambiguous.geometry.primitives.find((primitive) => primitive.material === 'pcb')!;
  ambiguous.geometry.primitives.push(structuredClone(pcb));
  expect(pcbEnvelopeColor(ambiguous, firstModel(ambiguous))).toBeUndefined();
  const withoutGap = structuredClone(ESP32_DEVKITC_32UE); delete withoutGap.specs.carrier_gap_mm;
  expect(pcbEnvelopeColor(withoutGap, firstModel(withoutGap))).toBeUndefined();
  expect(pcbEnvelopeColor(ESP32_DEVKITC_32UE, { ...firstModel(ESP32_DEVKITC_32UE), offset: [.25, 0, 12] })).toBeUndefined();
  expect(pcbEnvelopeColor(ESP32_DEVKITC_32UE, { assetId: 'missing', offset: [0, 0, 0], rotation: [0, 0, 0] })).toBeUndefined();
});

it('compares all transformed bounds for rotated and translated source substrates', () => {
  const def = structuredClone(ESP32_DEVKITC_32UE), model: PcbFootprintModel = { ...firstModel(def), offset: [5, -3, 12], rotation: [0, 0, 90] };
  expect(pcbEnvelopeColor(def, model)).toBeUndefined();
  const pcb = def.geometry.primitives.find((primitive) => primitive.material === 'pcb')!;
  pcb.rotation = [0, 0, 90]; pcb.position = [5, -3, .8];
  expect(pcbEnvelopeColor(def, model)).toBe(COLOR.pcbBlack);
});

it.each([ESP32_DEVKITC_32UE, RASPBERRY_PI_ZERO_2W])('colors the existing $name substrate without changing its preview geometry', async (def) => {
  const model = firstModel(def), color = pcbEnvelopeColor(def, model);
  const bytes = readFileSync('src/renderer/src/assets/pcb-models/' + model.assetId + '.glb');
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const prepared = preparePcbModel(gltf.scene, () => ({ authored: false, substrateColor: color }));
  gltf.scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(gltf.scene), actual = new Box3().setFromObject(prepared.scene);
  expect(actual.min.distanceTo(bounds.min)).toBeLessThan(1e-8); expect(actual.max.distanceTo(bounds.max)).toBeLessThan(1e-8);
  expect(triangles(prepared.scene)).toBe(triangles(gltf.scene));
  for (const [original, own] of prepared.materials) {
    expect((own as MeshStandardMaterial).color.equals(new Color(color))).toBe(true);
    expect((original as MeshStandardMaterial).color.equals(new Color('#ffffff'))).toBe(true);
  }
  prepared.dispose(); gltf.scene.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
  prepared.materials.forEach((_, material) => material.dispose());
});

it('keeps incompatible vertex attributes as separate meshes instead of dropping source geometry', () => {
  const source = new Group(), material = new MeshStandardMaterial(), a = new BufferGeometry(), b = new BufferGeometry();
  a.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  b.setAttribute('position', new Float32BufferAttribute([0, 0, 1, 1, 0, 1, 0, 1, 1], 3)); b.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  source.add(new Mesh(a, material), new Mesh(b, material));
  const prepared = preparePcbModel(source, () => ({ authored: true }));
  expect(prepared.draws).toBe(2); expect(triangles(prepared.scene)).toBe(2); prepared.dispose(); a.dispose(); b.dispose(); material.dispose();
});

it('keeps CAD face suffixes on semantic board surfaces matte while plated contacts stay metallic', () => {
  const source = new Group(), geometry = new BoxGeometry(), board = new MeshStandardMaterial({ color: '#d5b978' }), contact = board.clone();
  for (const name of ['Board', 'Board_1', 'Board12']) { const mesh = new Mesh(geometry, board); mesh.name = name; source.add(mesh); }
  const pin = new Mesh(geometry, contact); pin.name = 'Terminal'; source.add(pin);
  const prepared = preparePcbModel(source, () => ({ authored: true }));
  expect((prepared.materials.get(board) as MeshStandardMaterial).metalness).toBeLessThan(.1);
  expect((prepared.materials.get(contact) as MeshStandardMaterial).metalness).toBeGreaterThan(.7);
  expect((prepared.materials.get(board) as MeshStandardMaterial).color.equals(board.color)).toBe(true);
  prepared.dispose(); geometry.dispose(); board.dispose(); contact.dispose();
});

it.each([
  ['adafruit-815-revc', 2087, 18],
  ['kicad-pinsocket-2x20-p254-vertical', 1050, 2],
  ['samtec-ssw-120-01-g-d', 406, 1],
] as const)('batches the actual %s preview from %s to %s draws with identical bounds and triangles', async (id, sourceDraws, draws) => {
  const bytes = readFileSync('src/renderer/src/assets/pcb-models/' + id + '.glb');
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const prepared = preparePcbModel(gltf.scene, (material: Material) => {
    const index = gltf.parser.associations.get(material)?.materials, pbr = index === undefined ? undefined : gltf.parser.json.materials?.[index]?.pbrMetallicRoughness;
    return { authored: index !== undefined, metalness: pbr?.metallicFactor, roughness: pbr?.roughnessFactor };
  });
  gltf.scene.updateMatrixWorld(true);
  const before = new Box3().setFromObject(gltf.scene), after = new Box3().setFromObject(prepared.scene);
  expect(prepared.sourceDraws).toBe(sourceDraws); expect(prepared.draws).toBe(draws);
  expect(after.min.distanceTo(before.min)).toBeLessThan(.000001); expect(after.max.distanceTo(before.max)).toBeLessThan(.000001);
  expect(triangles(prepared.scene)).toBe(triangles(gltf.scene));
  for (const mesh of prepared.scene.children as Mesh[]) { expect(mesh.castShadow).toBe(true); expect(mesh.receiveShadow).toBe(true); }
  expect(after.getSize(new Vector3()).length()).toBeGreaterThan(0);
  prepared.dispose(); gltf.scene.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
  for (const material of prepared.materials.keys()) material.dispose();
});
