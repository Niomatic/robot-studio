import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { PCB_MODEL_ASSETS, pcbModelAsset } from '@core/pcbModelAssets';
import { resolvePcbModel } from './index';

it('resolves every licensed bundled STEP and pins every precomputed preview to its measured source', () => {
  for (const model of Object.values(PCB_MODEL_ASSETS)) {
    const resolved = resolvePcbModel(model.id);
    expect(resolved.bytes.subarray(0, 15).toString()).toContain('ISO-10303-21;');
    expect(resolved.licenseText.length).toBeGreaterThan(100);
    expect(resolved.source.url).toMatch(/^https:\/\//);
    expect([model.bounds.min, model.bounds.max].every((point) => point.length === 3 && point.every(Number.isFinite))).toBe(true);
    const preview = readFileSync(resolve('src/renderer/src/assets/pcb-models', model.id + '.glb'));
    expect(preview.toString('ascii', 0, 4)).toBe('glTF');
    expect(preview.byteLength).toBe(model.previewBytes);
    expect(createHash('sha256').update(preview).digest('hex')).toBe(model.previewSha256);
  }
});

it('rejects unknown paths and altered STEP bytes without silently using an unrelated model', () => {
  for (const id of ['../private.step', '__proto__', 'constructor', 'https://example.com/model.step']) expect(() => resolvePcbModel(id)).toThrow(/Unknown/);
  const root = mkdtempSync(join(tmpdir(), 'robot-pcb-model-integrity-')), asset = pcbModelAsset('adafruit-815-revc');
  writeFileSync(join(root, asset.fileName), 'ISO-10303-21; modified model');
  expect(() => resolvePcbModel(asset.id, root)).toThrow(/content check/);
});
