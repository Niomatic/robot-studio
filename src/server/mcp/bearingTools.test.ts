import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerBearingTools } from './bearingTools';
import { registerCatalogTools } from './catalogTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-bearing-tools-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');
  registerBearingTools(tool, run);
  registerCatalogTools(tool, { store } as McpContext, run);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, call };
}

describe('bearing library MCP tools (brief 148)', () => {
  it('tells an agent which series there are, and how a bearing is written', () => {
    const { call } = fixture();
    const all = call('list_standard_bearings');
    expect(all.total).toBeGreaterThan(2000);
    expect(all.idGrammar).toContain('bearing.ball.6204zz');
    const light = all.series.find((series: { series: string }) => series.series === '62');
    expect(light).toMatchObject({ type: 'deep-groove', standard: 'ISO 15, dimension series 02', closures: ['open', 'Z', 'ZZ', 'RS', '2RS'], bore_mm: { from: 10, to: 200 } });
    expect(light.examples).toContain('6200');
    expect(light.readFrom).toContain('NSK');
    const rollers = call('list_standard_bearings', { type: 'cylindrical' }).series;
    expect(rollers.every((series: { type: string }) => series.type === 'cylindrical')).toBe(true);
    expect(rollers[0].designs.map((design: { prefix: string }) => design.prefix)).toEqual(['NU', 'NJ', 'NUP', 'N']);
  });

  it('gives the bearing a designation names, places it, and the bearings that fit a place', () => {
    const { store, call } = fixture();
    const named = call('find_bearing', { designation: '6204-2RS1/C3' });
    expect(named).toMatchObject({ moduleId: 'bearing.ball.6204-2rs', designation: '6204-2RS', bore_mm: 20, outer_mm: 47, width_mm: 14, ports: ['bore', 'outer', 'face_a', 'face_b'] });
    expect(named.note).toContain('"C3" after the designation');
    expect(call('find_bearing', { designation: '608ZZ' }).note).toBeUndefined();
    expect(store.project.parts).toEqual([]);
    const placed = call('find_bearing', { designation: 'NU 205', place: true });
    expect(store.project.parts[0]).toMatchObject({ id: placed.part.id, moduleId: 'bearing.cylindrical.nu205' });
    expect(() => call('find_bearing', { designation: '9999' })).toThrow('has no bearing "9999"');

    const fits = call('find_bearing', { bore_mm: 8, max_outer_mm: 16, closure: 'ZZ' });
    expect(fits.bearings.map((bearing: { designation: string }) => bearing.designation)).toEqual(expect.arrayContaining(['688ZZ', 'MR128ZZ']));
    expect(fits.bearings.every((bearing: { bore_mm: number; outer_mm: number }) => bearing.bore_mm === 8 && bearing.outer_mm <= 16)).toBe(true);
    const many = call('find_bearing', { bore_mm: 20, limit: 5 });
    expect(many).toMatchObject({ shown: 5 });
    expect(many.total).toBeGreaterThan(5);
    expect(many.note).toContain('Narrow it');
  });

  it('finds library bearings through the catalog search, the one a query names first', () => {
    const { store, call } = fixture();
    const hits = call('search_catalog', { query: '6204-2RS' });
    expect(hits.modules[0]).toMatchObject({ id: 'bearing.ball.6204-2rs', category: 'bearing' });
    expect(hits.bearings).toContain('find_bearing');
    expect(call('search_catalog', { query: '20x47x14', limit: 50 }).modules.map((def: { id: string }) => def.id)).toEqual(expect.arrayContaining(['bearing.ball.6204zz', 'bearing.cylindrical.nu204']));
    expect(call('search_catalog', { query: 'nema17' }).bearings).toBeUndefined();
    // Any of them is a module like the listed ones: by id, into the project, and into its package.
    expect(call('get_module', { moduleId: 'bearing.ball.6305-2rs' })).toMatchObject({ name: '6305-2RS ball bearing 25×62×17', size_mm: [62, 62, 17] });
    store.dispatch({ type: 'part.add', moduleId: 'bearing.ball.6305-2rs' }, 'test');
    expect(store.listing().files.map((file) => file.path)).toContain('library/bearing/bearing.ball.6305-2rs.json');
  });
});
