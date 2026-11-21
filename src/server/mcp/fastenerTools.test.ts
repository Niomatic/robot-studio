import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerCatalogTools } from './catalogTools';
import { registerFastenerTools } from './fastenerTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-fastener-tools-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');
  registerFastenerTools(tool, run);
  registerCatalogTools(tool, { store } as McpContext, run);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, call };
}

describe('fastener library MCP tools (brief 148, roadmap item 20)', () => {
  it('lists the same hole and die choices as the editor and provides feature parameters without editing the project', () => {
    const { call, store } = fixture();
    const { families } = call('list_hole_presets');
    expect(families.map((family: { kind: string }) => family.kind)).toEqual(['clearance', 'counterbore', 'countersink', 'tapped', 'externalThread']);
    expect(call('list_hole_presets', { kind: 'clearance', size: 'M12' }).parameters).toEqual({ op: 'hole', diameter: 13.5, preset: { kind: 'clearance', size: 'M12', fit: 'medium' } });
    expect(call('list_hole_presets', { kind: 'tapped', size: 'M10x1.25' })).toMatchObject({ tapDrill: 8.8, parameters: { diameter: 10, profile: { type: 'tapped', thread: 'M10x1.25', representation: 'tap-drill' } } });
    expect(call('list_hole_presets', { kind: 'externalThread', size: 'M3' })).toMatchObject({ pitch: 0.5, representations: ['cosmetic', 'modeled'], parameters: { op: 'externalThread', thread: 'M3', representation: 'cosmetic' } });
    expect(() => call('list_hole_presets', { kind: 'tapped', size: 'M3', fit: 'coarse' })).toThrow('clearance');
    expect(store.project.parts).toHaveLength(0);
  });

  it('tells an agent which families there are, their sizes and their lengths', () => {
    const { call } = fixture();
    const all = call('list_standard_fasteners');
    expect(all.total).toBeGreaterThan(1500);
    expect(all.idGrammar).toContain('fastener.screw.shcs-m3x10');
    expect(all.families.map((family: { standard: string }) => family.standard)).toEqual(['ISO 4762', 'ISO 7380-1', 'ISO 10642', 'ISO 4017', 'ISO 4026', 'ISO 4027', 'ISO 4029', 'ISO 4032', 'ISO 4035', 'ISO 7040', 'ISO 10511', 'ISO 7089', 'ISO 7093-1', 'ISO 7092', 'DIN 471', 'DIN 472', 'ISO 8734', 'ISO 2338']);
    const cap = all.families[0];
    expect(cap).toMatchObject({ family: 'iso4762', type: 'socket-cap', alsoAskedForAs: ['DIN 912'] });
    expect(cap.threads).toEqual(expect.arrayContaining(['M1.6', 'M3', 'M24']));
    expect(cap.nominal_lengths_mm.slice(0, 6)).toEqual([2.5, 3, 4, 5, 6, 8]);
    expect(cap.readFrom).toContain('bd_warehouse');
    const rings = call('list_standard_fasteners', { type: 'ring-external' }).families;
    expect(rings).toHaveLength(1);
    expect(rings[0]).toMatchObject({ standard: 'DIN 471', diameters_mm: { from: 3, to: 300 } });
  });

  it('gives the fastener a designation names, places it, and the lengths of a size', () => {
    const { store, call } = fixture();
    const named = call('find_fastener', { designation: 'DIN 912 M4x16' });
    expect(named).toMatchObject({ moduleId: 'fastener.screw.shcs-m4x16', designation: 'ISO 4762 M4×16', standard: 'ISO 4762', thread: 'M4', length_mm: 16, ports: ['shank'], specs: { head_diameter_mm: 7, head_height_mm: 4, socket_mm: 3, clearance_hole_mm: 4.5, tap_drill_mm: 3.3 } });
    expect(store.project.parts).toEqual([]);
    const placed = call('find_fastener', { designation: 'M5 nyloc', place: true });
    expect(store.project.parts[0]).toMatchObject({ id: placed.part.id, moduleId: 'fastener.nut.lock-m5' });
    expect(call('find_fastener', { designation: 'DIN 471 20' })).toMatchObject({ moduleId: 'fastener.ring.ext-20', diameter_mm: 20, specs: { groove_diameter_mm: 19, groove_width_mm: 1.3 } });
    // Without its length: the standard lengths of that size, and nothing is placed.
    const lengths = call('find_fastener', { designation: 'ISO 4762 M3', place: true });
    expect(lengths.fasteners.map((item: { length_mm: number }) => item.length_mm)).toEqual([5, 6, 8, 10, 12, 16, 20, 25, 30]);
    expect(lengths.note).toContain('names no length');
    expect(store.project.parts).toHaveLength(1);
    expect(call('find_fastener', { designation: 'M3x10' }).note).toContain('several kinds');
    expect(() => call('find_fastener', { designation: 'ISO 4762 M3x11' })).toThrow('has no fastener "ISO 4762 M3x11"');
  });

  it('gives the fasteners that fit a need, and finds them through the catalog search', () => {
    const { store, call } = fixture();
    const fits = call('find_fastener', { kind: 'ISO 4762', thread: 'M4', min_length_mm: 10, max_length_mm: 20 });
    expect(fits.fasteners.map((item: { moduleId: string }) => item.moduleId)).toEqual(['fastener.screw.shcs-m4x10', 'fastener.screw.shcs-m4x12', 'fastener.screw.shcs-m4x16', 'fastener.screw.shcs-m4x20']);
    const many = call('find_fastener', { kind: 'screw', limit: 5 });
    expect(many).toMatchObject({ shown: 5 });
    expect(many.total).toBeGreaterThan(500);
    expect(many.note).toContain('Narrow it');

    const hits = call('search_catalog', { query: 'ISO 4762 M4x25' });
    expect(hits.modules[0]).toMatchObject({ id: 'fastener.screw.shcs-m4x25', category: 'fastener' });
    expect(hits.fasteners).toContain('find_fastener');
    expect(call('search_catalog', { query: 'nema17' }).fasteners).toBeUndefined();
    // Any of them is a module like the listed ones: by id, into the project, and into its package.
    expect(call('get_module', { moduleId: 'fastener.screw.fhcs-m4x10' })).toMatchObject({ name: 'M4×10 countersunk socket screw', size_mm: [8.96, 8.96, 10] });
    store.dispatch({ type: 'part.add', moduleId: 'fastener.screw.fhcs-m4x10' }, 'test');
    expect(store.listing().files.map((file) => file.path)).toContain('library/fastener/fastener.screw.fhcs-m4x10.json');
  });
});
