import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerCatalogTools } from './catalogTools';
import { registerLibraryBrowseTools } from './libraryBrowseTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-library-browse-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');
  registerLibraryBrowseTools(tool, (id) => store.lookup(id));
  registerCatalogTools(tool, { store } as McpContext, run);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, call };
}

describe('the standard libraries over MCP: list, details, search (brief 149)', () => {
  it('opens a library: what it is and its groups', () => {
    const { call } = fixture();
    const fasteners = call('get_library', { library: 'robotstudio.fasteners' });
    expect(fasteners).toMatchObject({ id: 'robotstudio.fasteners', name: 'Fasteners', builtin: true, kind: 'mechanical', parts: 1607 });
    expect(fasteners.groups).toHaveLength(18);
    expect(fasteners.groups[0]).toMatchObject({ id: 'iso4762', name: 'Socket head cap screw', standard: 'ISO 4762 · DIN 912', sizes: 'M1.6 … M24', parts: 188 });
    expect(fasteners.groups[0].readFrom).toContain('bd_warehouse');
    expect(call('get_library', { library: 'robotstudio.bearings' }).groups.map((group: { id: string }) => group.id)).toContain('tapered-roller');
    expect(() => call('get_library', { library: 'nothing' })).toThrow('The libraries in effect: robotstudio.passives, robotstudio.bearings, robotstudio.fasteners');
  });

  it('lists the parts of a library and of a group page by page, and searches inside them', () => {
    const { call } = fixture();
    const first = call('list_library_parts', { library: 'robotstudio.fasteners', group: 'iso4762', limit: 10 });
    expect(first).toMatchObject({ library: 'robotstudio.fasteners', group: 'iso4762', groupName: 'Socket head cap screw', total: 188, offset: 0, shown: 10, nextOffset: 10 });
    expect(first.parts[0]).toMatchObject({ moduleId: 'fastener.screw.shcs-m1.6x2.5', standard: 'ISO 4762', specs: { thread: 'M1.6', length_mm: 2.5 } });
    // Page after page reaches every part once, and the last page says there is no next one.
    const seen = new Set<string>();
    for (let offset = 0, guard = 0; offset !== undefined && guard < 10; guard++) {
      const page = call('list_library_parts', { library: 'robotstudio.fasteners', group: 'iso4762', offset, limit: 50 });
      for (const part of page.parts) seen.add(part.moduleId);
      offset = page.nextOffset;
    }
    expect(seen.size).toBe(188);
    const found = call('list_library_parts', { library: 'robotstudio.bearings', query: '6204-2RS' });
    expect(found.parts[0]).toMatchObject({ moduleId: 'bearing.ball.6204-2rs', specs: { bore_mm: 20, outer_diameter_mm: 47 } });
    expect(call('list_library_parts', { library: 'robotstudio.fasteners', query: 'DIN 471 20' }).parts[0].moduleId).toBe('fastener.ring.ext-20');
    // A board component: one row for each package, and the note that says how any value is made.
    const chips = call('list_library_parts', { library: 'robotstudio.passives', group: 'resistor.chip' });
    expect(chips.note).toContain('standard_component');
    expect(chips.parts.map((part: { moduleId: string }) => part.moduleId)).toContain('std.r.0603.1k.1pct');
    expect(call('list_library_parts', { library: 'robotstudio.fasteners' }).total).toBe(1607);
    expect(() => call('list_library_parts', { library: 'robotstudio.fasteners', group: 'iso9999' })).toThrow('has no group "iso9999". Its groups: iso4762');
  });

  it('gives everything about one part, with the library it comes from, and its dimension drawing', () => {
    const { call } = fixture();
    const screw = call('get_module', { moduleId: 'fastener.screw.shcs-m4x16' });
    expect(screw).toMatchObject({ name: 'M4×16 socket head cap screw', standard: 'ISO 4762', library: { id: 'robotstudio.fasteners', name: 'Fasteners', group: 'iso4762', groupName: 'Socket head cap screw' }, specs: { head_diameter_mm: 7 }, size_mm: [7, 7, 20] });
    expect(screw.dimensionDrawing).toContain('get_dimension_drawing');
    expect(call('get_module', { moduleId: 'bearing.ball.6204zz' }).library).toMatchObject({ id: 'robotstudio.bearings', group: 'deep-groove-ball' });
    const board = call('get_module', { moduleId: 'controller.arduino-uno-r3' });
    expect(board.library).toBeUndefined();
    expect(board.dimensionDrawing).toBeUndefined();

    const drawing = call('get_dimension_drawing', { moduleId: 'bearing.ball.6204zz' });
    expect(drawing).toMatchObject({ moduleId: 'bearing.ball.6204zz', dimensions: [{ letter: 'D', value: 47, unit: 'mm', what: 'Outside diameter' }, { letter: 'd', value: 20, unit: 'mm', what: 'Bore' }, { letter: 'B', value: 14, unit: 'mm', what: 'Width' }] });
    expect(drawing.view).toContain('Cut along its axis');
    expect(drawing.svg).toBeUndefined();
    const withSvg = call('get_dimension_drawing', { moduleId: 'fastener.screw.shcs-m4x16', svg: true });
    expect(withSvg.dimensions).toContainEqual({ value: 'M4', what: 'Thread' });
    expect(withSvg.svg).toContain('<svg');
    expect(() => call('get_dimension_drawing', { moduleId: 'controller.arduino-uno-r3' })).toThrow('has no dimension drawing');
    expect(() => call('get_dimension_drawing', { moduleId: 'nothing.there' })).toThrow('is not in the catalog or a library');
  });

  it('searches the catalog inside one library, and pages through what it finds', () => {
    const { call } = fixture();
    const inFasteners = call('search_catalog', { query: 'm4', library: 'robotstudio.fasteners', limit: 20 });
    expect(inFasteners.modules.every((module: { id: string }) => module.id.startsWith('fastener.'))).toBe(true);
    expect(inFasteners.total).toBeGreaterThan(50);
    expect(inFasteners.nextOffset).toBe(20);
    const next = call('search_catalog', { query: 'm4', library: 'robotstudio.fasteners', limit: 20, offset: 20 });
    expect(next.offset).toBe(20);
    expect(next.modules[0].id).not.toBe(inFasteners.modules[0].id);
    expect(call('search_catalog', { query: '6204', library: 'robotstudio.fasteners' }).total).toBe(0);
    expect(() => call('search_catalog', { query: 'm4', library: 'nothing' })).toThrow('There is no library "nothing"');
    // Without a library it is the search it was.
    expect(call('search_catalog', { query: 'ISO 4762 M4x25' }).modules[0].id).toBe('fastener.screw.shcs-m4x25');
  });
});
