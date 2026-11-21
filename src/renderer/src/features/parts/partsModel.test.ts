import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { buildTemplateModule } from '@core/templates';
import type { ModuleDef } from '@core/types';
import { filterParts, partEntries, partSize } from './partsModel';

const plate = (name: string, material = 'aluminium'): ModuleDef => buildTemplateModule({ template: 'plate', name, material });

describe('Parts inventory', () => {
  it('counts instances once while retaining unused definitions and their order', () => {
    const project = createProject('Parts fixture');
    project.customModules = [plate('Base'), plate('Cover', 'petg'), plate('Spare')];
    project.parts = ['custom.base', 'custom.cover', 'custom.base', 'catalog.part'].map((moduleId, i) => ({ id: `P${i}`, moduleId, name: moduleId, position: [0, 0, 0], rotation: [0, 0, 0] }));
    const before = JSON.stringify(project);
    const entries = partEntries(project);
    expect(entries.map(({ module, quantity }) => [module.name, quantity])).toEqual([['Base', 2], ['Cover', 1], ['Spare', 0]]);
    expect(entries[0].module).toBe(project.customModules[0]);
    expect(JSON.stringify(project)).toBe(before);
  });

  it('searches names, ids, material, process and category independently of case', () => {
    const base = plate('Base'), cover = plate('Roof', 'petg');
    const entries = [base, cover].map((module) => ({ module, quantity: 0 }));
    for (const query of [' bAsE ', 'CUSTOM.BASE', '6061', 'CNC MACHINING']) expect(filterParts(entries, query, 'all').map((e) => e.module)).toEqual([base]);
    expect(filterParts(entries, 'structure', 'all')).toHaveLength(2);
    expect(filterParts(entries, 'not present', 'all')).toEqual([]);
    expect(filterParts(entries, 'PETG', 'cnc')).toEqual([]);
    expect(filterParts(entries, 'PETG', '3d-print').map((e) => e.module)).toEqual([cover]);
  });

  it('distinguishes explicitly other processes from an unassigned imported part', () => {
    const made = plate('Custom process');
    made.manufacturing = { process: 'other' };
    const imported = plate('Vendor STEP');
    delete imported.manufacturing;
    const entries = [made, imported].map((module) => ({ module, quantity: 1 }));
    expect(filterParts(entries, '', 'other').map((e) => e.module)).toEqual([made]);
    expect(filterParts(entries, '', 'unassigned').map((e) => e.module)).toEqual([imported]);
    expect(filterParts(entries, '', 'all')).toHaveLength(2);
  });

  it('finds the same definition through laser and sheet metal without inferring CNC from bench work', () => {
    const module = plate('Cover', 'acrylic');
    module.manufacturing = { process: 'laser-cut', material: 'Aluminium 5052', steps: [{ op: 'laser' }, { op: 'bend' }, { op: 'thread' }] };
    const entries = [{ module, quantity: 3 }];
    expect(filterParts(entries, '', 'laser-cut')).toEqual(entries);
    expect(filterParts(entries, 'sheet metal', 'sheet-metal')).toEqual(entries);
    expect(filterParts(entries, '', 'cnc')).toEqual([]);
    expect(filterParts(entries, '', 'all')).toEqual(entries);
  });
});

describe('Part dimensions', () => {
  it('uses exact measured bounds over the quick shape, with one decimal at most', () => {
    const module = plate('Measured');
    module.solid!.derived = { hash: 'test', bounds: { min: [-2, -1, 0], max: [10.25, 6, 3] }, volume_mm3: 200, centerOfMass: [0, 0, 0], triangles: 12 };
    expect(partSize(module)).toBe('12.3 × 7 × 3 mm');
    delete module.solid!.derived;
    expect(partSize(module)).toBe('120 × 80 × 3 mm');
  });

  it('falls back from invalid measured bounds and refuses empty or non-finite geometry', () => {
    const module = plate('Bounds');
    module.solid!.derived = { hash: 'test', bounds: { min: [NaN, 0, 0], max: [10, 10, 3] }, volume_mm3: 200, centerOfMass: [0, 0, 0], triangles: 12 };
    expect(partSize(module)).toBe('120 × 80 × 3 mm');
    delete module.solid!.derived;
    module.geometry = { primitives: [] };
    expect(partSize(module)).toBe('Size not available');
    module.geometry = { primitives: [{ shape: { type: 'box', size: [Infinity, 10, 3] } }] };
    expect(partSize(module)).toBe('Size not available');
  });
});
