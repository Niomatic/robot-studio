import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { drawingIssues } from '@core/drawing/checks';
import { box } from '@core/catalog/helpers';
import { normalizeProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { localKernel } from '../kernel/Kernel';
import { processes } from '../mcp/schemas';
import { ProjectStore } from '../store';
import { DrawingService } from './DrawingService';
import { SolidService } from './SolidService';

it('keeps PCB substrates in the made BOM while directing fabrication to native PCB files', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-pcb-drawing-'));
  try {
    const store = new ProjectStore(folder);
    const pcb: ModuleDef = { id: 'test.carrier', name: 'Carrier substrate', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [box([80, 60, 1.6], [0, 0, 0], '#006633', 'pcb')] }, manufacturing: { process: 'pcb', material: 'FR-4' }, solid: { features: [{ op: 'box', size: [80, 60, 1.6] }], color: '#006633' } };
    const plate: ModuleDef = { ...pcb, id: 'test.plate', name: 'CNC plate', manufacturing: { process: 'cnc', material: 'aluminium' } };
    store.project.customModules = [pcb, plate];
    store.project.parts = [pcb, plate].map((def, i) => ({ id: `P${i + 1}`, moduleId: def.id, name: def.name, position: [0, 0, 0], rotation: [0, 0, 0] }));
    store.project = normalizeProject(JSON.parse(JSON.stringify(store.project)));
    const service = new DrawingService(store, localKernel, new SolidService(store, localKernel, folder));
    expect(processes).toContain('pcb');
    expect(store.lookup(pcb.id)?.manufacturing?.process).toBe('pcb');
    expect(service.madeParts().map(def => def.id)).toEqual([plate.id]);
    expect(drawingIssues(store.project, id => store.lookup(id))).toMatchObject([{ code: 'drawing.no_tolerance', parts: ['P2'] }]);
    await expect(service.drawing(pcb.id)).rejects.toThrow(/export_kicad_fabrication/);
    await expect(service.outline(pcb.id)).rejects.toThrow(/plated\/nonplated drills/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
