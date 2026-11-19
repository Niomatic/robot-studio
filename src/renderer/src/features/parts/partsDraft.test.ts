import { describe, expect, it } from 'vitest';
import { buildTemplateModule } from '@core/templates';
import type { ModuleDef } from '@core/types';
import { designSourceKey, mergeTemplateDraft, uniqueDesignId } from './partsDraft';

const plate = (params: Record<string, number> = {}, material = 'petg'): ModuleDef => buildTemplateModule({ template: 'plate', name: 'Top panel', params, material });

describe('template draft preservation', () => {
  it('updates template geometry and ports while retaining source metadata and extra connections', () => {
    const source = plate();
    source.group = 'cover';
    source.category = 'custom';
    source.description = 'Camera enclosure';
    source.manufacturer = 'Robot workshop';
    source.tags!.push('camera-panel');
    source.specs.finish_note = 'Protect the lens';
    source.pins = [{ id: 'GND', name: 'Ground lug', kind: 'ground' }];
    source.ports!.push({ id: 'camera_seat', kind: 'face', position: [3, 4, 5], axis: [0, 0, 1] });
    source.manufacturing = { ...source.manufacturing!, note: 'Print face down.', fill: 0.4, tolerance: 'c', finish: 'As printed', ra_um: 6.3, revision: 'B', tolerances: [{ feature: 'hole', diameter: 3.2, fit: 'H12' }] };
    const before = JSON.stringify(source);
    const generated = plate({ thickness: 5 }, 'pla');
    const result = mergeTemplateDraft(source, generated);
    expect(result).toMatchObject({ id: source.id, name: generated.name, group: 'cover', category: 'custom', description: 'Camera enclosure', manufacturer: 'Robot workshop', pins: source.pins, parametric: generated.parametric, geometry: generated.geometry, solid: generated.solid });
    expect(result.specs).toMatchObject({ finish_note: 'Protect the lens', material: 'PLA', size_mm: '120×80×5' });
    expect(result.manufacturing).toEqual({ ...source.manufacturing, material: 'PLA' });
    expect(result.ports!.find((port) => port.id === 'top')!.position).toEqual([0, 0, 5]);
    expect(result.ports!.find((port) => port.id === 'camera_seat')).toEqual(source.ports!.at(-1));
    expect(result.ports!.map((port) => port.id)).toHaveLength(new Set(result.ports!.map((port) => port.id)).size);
    expect(result.tags).toEqual(['custom', 'plate', 'pla', 'camera-panel']);
    expect(JSON.stringify(source)).toBe(before);
  });

  it('returns a new design unchanged when there is no source to preserve', () => {
    const generated = plate();
    expect(mergeTemplateDraft(undefined, generated)).toBe(generated);
  });

  it('refuses to overwrite a custom mounting point when new holes claim the same id', () => {
    const source = plate({ holes_x: 0 });
    source.ports!.push({ id: 'hole1', kind: 'face', position: [3, 4, 5], axis: [0, 0, 1] });
    expect(() => mergeTemplateDraft(source, plate())).toThrow(/already used by a custom mounting point/);
  });
});

describe('draft source identity', () => {
  it('ignores cached measurements but detects process, geometry and connection edits', () => {
    const source = plate();
    const key = designSourceKey(source);
    const measured = structuredClone(source);
    measured.solid!.derived = { hash: 'measured', bounds: { min: [0, 0, 0], max: [120, 80, 3] }, volume_mm3: 2000, centerOfMass: [0, 0, 0], triangles: 12 };
    expect(designSourceKey(measured)).toBe(key);
    for (const change of [
      (module: ModuleDef) => { module.manufacturing!.process = 'cnc'; },
      (module: ModuleDef) => { module.manufacturing!.material = 'Nylon'; },
      (module: ModuleDef) => { module.solid!.features.push({ op: 'hole', diameter: 2, at: [1, 1, 3] }); },
      (module: ModuleDef) => { module.group = 'cover'; },
      (module: ModuleDef) => { module.ports!.push({ id: 'fixture', kind: 'face', position: [0, 0, 2], axis: [0, 0, 1] }); },
    ]) {
      const edited = structuredClone(source);
      change(edited);
      expect(designSourceKey(edited)).not.toBe(key);
    }
  });
});

describe('unique design ids', () => {
  it('reserves room for a suffix at the id length limit, including multiple collisions', () => {
    const base = `custom.${'x'.repeat(100)}`;
    const source = plate();
    const modules = [base.slice(0, 80), `${base.slice(0, 78)}-2`, `${base.slice(0, 78)}-3`].map((id) => ({ ...source, id }));
    expect(uniqueDesignId(base, modules)).toBe(`${base.slice(0, 78)}-4`);
    expect(uniqueDesignId(base, modules)).toHaveLength(80);
    expect(uniqueDesignId('custom.new', modules)).toBe('custom.new');
  });
});
