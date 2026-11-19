import { describe, expect, it, vi } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { normalizeModule } from '@core/project';
import { buildModule } from './build';
import { drawn } from './display';

vi.mock('@/three/solidMesh', () => ({ EDGE_MATERIAL: null }));

describe('typed lamp surfaces', () => {
  it('retains lamp faces through loading and batches them separately from the housing', () => {
    const def = normalizeModule({ id: 'test.lamp', name: 'Lamp', geometry: { primitives: [
      { shape: { type: 'box', size: [20, 5, 1] }, material: 'plastic' },
      { shape: { type: 'box', size: [4, 4, 1] }, position: [-5, 0, 1], color: '#d4f5ff', material: 'emissive' },
      { shape: { type: 'box', size: [4, 4, 1] }, position: [5, 0, 1], color: '#d4f5ff', material: 'emissive' },
    ] } }, 'project');
    expect(def.geometry.primitives.filter((p) => p.material === 'emissive')).toHaveLength(2);
    expect(buildModule(def).map((mesh) => mesh.material).sort()).toEqual(['emissive', 'plastic']);
    const optic = normalizeModule({ ...def, solid: { features: [{ op: 'box', size: [20, 5, 1] }], material: 'emissive' } }, 'project');
    expect(optic.solid?.material).toBe('emissive');
    expect(() => normalizeModule({ ...def, solid: { features: [{ op: 'box', size: [1, 1, 1] }], material: 'unknown' } }, 'project')).toThrow(/display material/);
    for (const theme of ['dark', 'light'] as const) {
      const material = drawn('realistic', 'normal', theme).faces.emissive;
      expect(material).toBeInstanceOf(MeshBasicMaterial);
      expect(material.toneMapped).toBe(false);
      expect(drawn('wireframe', 'normal', theme).faces.emissive.visible).toBe(false);
      expect(drawn('realistic', 'faded', theme).faces.emissive).not.toBe(material);
    }
  });
});
