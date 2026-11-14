import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerSchematicTools } from './schematicTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-sheet-tools-')));
  const parts = [10, 30].map((x) => {
    const id = String(store.dispatch({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000', boardId: 'PCB1', position: [0, 0, 0] }, 'test').id);
    store.dispatch({ type: 'pcb.place', partId: id, x, y: 10 }, 'test');
    return id;
  });
  store.dispatch({ type: 'net.connect', name: 'SHEET_LINK', pins: parts.map((partId) => ({ partId, pinId: '1' })) }, 'test');
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const writes: string[] = [];
  const tool: ToolRegistrar = (name, options, handler) => {
    handlers.set(name, handler as (args: Record<string, unknown>) => unknown);
    if (options.write) writes.push(name);
  };
  registerSchematicTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'test'));
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, parts, writes, call };
}

describe('schematic sheet MCP tools', () => {
  it('creates and reads real page membership with original remote net references', () => {
    const t = fixture();
    try {
      expect(t.writes).toEqual(['create_schematic_sheet', 'update_schematic_sheet', 'remove_schematic_sheet', 'assign_to_schematic_sheet']);
      const sheet = t.call('create_schematic_sheet', { boardId: 'PCB1', name: 'Power supply' });
      t.call('assign_to_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id, partIds: [t.parts[1]] });
      expect(t.call('list_schematic_sheets').sheets.map((page: { id: string; parts: string[] }) => ({ id: page.id, parts: page.parts }))).toEqual([{ id: 'SCH1', parts: [t.parts[0]] }, { id: sheet.id, parts: [t.parts[1]] }]);
      const read = t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id });
      expect(read.parts.map((part: { id: string }) => part.id)).toEqual([t.parts[1]]);
      expect(read.nets[0].nodes).toEqual(t.store.project.nets[0].nodes);
      expect(read.nets[0].endpoints).toEqual(t.parts.map((partId, index) => ({ partId, pinId: '1', location: { boardId: 'PCB1', sheetId: index ? sheet.id : 'SCH1' } })));
    } finally { t.store.flush(); }
  });

  it('keeps the physical board and nets intact through rename, page assignment and page removal', () => {
    const t = fixture();
    try {
      const before = JSON.stringify({ pcb: t.store.project.pcb, nets: t.store.project.nets });
      const sheet = t.call('create_schematic_sheet', { boardId: 'PCB1', name: 'Power' });
      t.call('assign_to_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id, partIds: t.parts });
      t.call('update_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id, name: 'Power and logic' });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id }).sheet.name).toBe('Power and logic');
      t.call('remove_schematic_sheet', { boardId: 'PCB1', sheetId: sheet.id });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1' }).parts).toHaveLength(2);
      expect(JSON.stringify({ pcb: t.store.project.pcb, nets: t.store.project.nets })).toBe(before);
    } finally { t.store.flush(); }
  });
});
