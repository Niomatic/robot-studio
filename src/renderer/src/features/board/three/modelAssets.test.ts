import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Box3, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { PCB_MODEL_ASSETS } from '@core/pcbModelAssets';
import { modelPreviewUrl } from './modelPreview';

it.each(Object.values(PCB_MODEL_ASSETS))('loads only allowlisted GLB bytes and matches STEP axes/units/bounds: $id', async (asset) => {
  const url = await modelPreviewUrl(asset.id);
  expect(url).toMatch(/^data:/);
  const preview = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  expect(preview).toEqual(readFileSync(resolve('src/renderer/src/assets/pcb-models', asset.id + '.glb')));
  const gltf = await new GLTFLoader().parseAsync(preview.buffer.slice(preview.byteOffset, preview.byteOffset + preview.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  const actual = new Box3().setFromObject(gltf.scene).applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2).scale(new Vector3(1000, 1000, 1000)));
  for (const [a, b] of [[actual.min.toArray(), asset.bounds.min], [actual.max.toArray(), asset.bounds.max]]) for (let axis = 0; axis < 3; axis++) expect(Math.abs(a[axis] - b[axis])).toBeLessThan(0.02);
});

it('rejects remote paths and unknown asset IDs without starting a dynamic import', () => {
  expect(() => modelPreviewUrl('https://example.com/body.glb')).toThrow(/Unknown/);
  expect(() => modelPreviewUrl('../private.glb')).toThrow(/Unknown/);
});
