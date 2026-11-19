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
  it('draws a module as sub-components and places one of them (brief 166, S3g)', () => {
    const t = fixture();
    try {
      const esp = String(t.store.dispatch({ type: 'part.add', moduleId: 'controller.esp32-devkit-v1', boardId: 'PCB1', schematic: { x: 600, y: 100 } }, 'test').id);
      expect(t.call('set_schematic_units', { module: 'controller.esp32-devkit-v1', split: 'power' })).toMatchObject({ units: ['Signals', 'Power'], parts: [esp] });
      const sheet = t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' });
      const symbol = sheet.drawing.symbols.find((item: { part: string }) => item.part === esp);
      expect(symbol.units.map((unit: { name: string }) => unit.name)).toEqual(['Signals', 'Power']);
      expect(symbol.bundle[0]).toBeLessThan(symbol.units[0].box[0]);
      t.call('move_schematic_unit', { partId: esp, unit: 'Power', x: 600, y: 900 });
      const at = t.store.project.parts.find((part) => part.id === esp)!.schematic!;
      expect(at.units).toEqual({ 2: { dx: 600 - at.x, dy: 900 - at.y } });
      expect(() => t.call('move_schematic_unit', { partId: esp, unit: 'Memory', x: 0, y: 0 })).toThrow(/Signals, Power/);
      t.call('set_schematic_units', { module: 'controller.esp32-devkit-v1', units: [] });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' }).drawing.symbols.find((item: { part: string }) => item.part === esp).units).toBeUndefined();
    } finally { t.store.flush(); }
  });

  it('creates and reads real page membership with original remote net references', () => {
    const t = fixture();
    try {
      expect(t.writes).toEqual(['draw_schematic_wires', 'draw_schematic_net_as_labels', 'move_schematic_symbols', 'copy_schematic_parts', 'repeat_schematic_parts', 'mark_no_connect', 'align_schematic_symbols', 'set_schematic_note', 'set_schematic_frame', 'set_schematic_shape', 'remove_schematic_shapes', 'set_schematic_symbol', 'set_schematic_units', 'move_schematic_unit', 'set_schematic_bus', 'remove_schematic_buses', 'move_schematic_sheet', 'remove_schematic_note', 'create_schematic_sheet', 'update_schematic_sheet', 'remove_schematic_sheet', 'assign_to_schematic_sheet']);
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

  it('gives agents the page as drawn, and lets them draw a net by hand and back to automatic', () => {
    const t = fixture();
    try {
      const { drawing } = t.call('get_schematic_sheet', { boardId: 'PCB1' });
      expect(drawing.grid).toBe(20);
      const net = drawing.nets.find((item: { net: string }) => item.net === 'SHEET_LINK');
      expect(net).toMatchObject({ drawnAs: 'wires', byHand: false });
      const anchors = new Map(drawing.symbols.flatMap((sym: { pins: { pin: string; at: [number, number] }[] }) => sym.pins.map((pin) => [pin.pin, pin.at])));
      const [a, b] = t.parts.map((id) => anchors.get(`${id}.1`) as [number, number]);
      const via: [number, number][] = [[a[0], a[1] - 40], [a[0] - 60, a[1] - 40], [a[0] - 60, b[1] - 40], [b[0], b[1] - 40]];
      expect(t.call('draw_schematic_wires', { net: 'SHEET_LINK', wires: [{ from: `${t.parts[0]}.1`, to: `${t.parts[1]}.1`, via }] })).toMatchObject({ drawn: 'by hand', wires: 1 });
      const after = t.call('get_schematic_sheet', { boardId: 'PCB1' }).drawing.nets.find((item: { net: string }) => item.net === 'SHEET_LINK');
      expect(after.byHand).toBe(true);
      expect(after.wires[0].points).toEqual([a, ...via, b]);
      expect(() => t.call('draw_schematic_wires', { net: 'SHEET_LINK', wires: [{ from: `${t.parts[0]}.1`, to: `${t.parts[0]}.2` }] })).toThrow(/not a pin of net/);
      t.call('draw_schematic_wires', { net: 'SHEET_LINK', wires: null });
      expect(t.store.project.schematicWires).toBeUndefined();
    } finally { t.store.flush(); }
  });

  it('lets agents edit a sheet as a person does: labels, a block moved, a piece copied, a pin flagged, what looks wrong', () => {
    const t = fixture();
    try {
      const [r1, r2] = t.parts;
      expect(t.call('draw_schematic_net_as_labels', { net: 'SHEET_LINK', labels: true })).toMatchObject({ drawnAs: 'labels' });
      const sheet = () => t.call('get_schematic_sheet', { boardId: 'PCB1' }).drawing;
      expect(sheet().nets.find((net: { net: string }) => net.net === 'SHEET_LINK')).toMatchObject({ drawnAs: 'labels', labelsByChoice: true });
      t.call('draw_schematic_net_as_labels', { net: 'SHEET_LINK', labels: false });
      const before = t.store.project.parts.map((part) => part.schematic);
      expect(t.call('move_schematic_symbols', { partIds: t.parts, dx: 40, dy: 20 })).toMatchObject({ by: [40, 20] });
      expect(t.store.project.parts.map((part) => part.schematic)).toEqual(before.map((at) => ({ ...at!, x: at!.x + 40, y: at!.y + 20 })));
      const copied = t.call('copy_schematic_parts', { partIds: t.parts, at: { x: 1000, y: 1000 } });
      expect(copied.ids).toHaveLength(2);
      const link = t.store.project.nets.find((net) => net.nodes.some((node) => node.partId === copied.ids[0]))!;
      expect(link.name).toBe('SHEET_LINK_2');
      const repeated = t.call('repeat_schematic_parts', { partIds: t.parts, count: 2, step: { dx: 0, dy: 600 } });
      expect(repeated.channels).toHaveLength(2);
      expect(repeated.channels.map((channel: { ids: string[] }) => t.store.project.nets.find((net) => net.nodes.some((node) => node.partId === channel.ids[0]))!.name)).toEqual(['SHEET_LINK_3', 'SHEET_LINK_4']);
      t.call('mark_no_connect', { pins: [`${r1}.2`] });
      expect(sheet().symbols.find((sym: { part: string }) => sym.part === r1).noConnect).toEqual([`${r1}.2`]);
      expect(() => t.call('mark_no_connect', { pins: [`${r1}.1`] })).toThrow(/disconnect it/);
      expect(sheet().findings).toEqual([]);
      expect(r2).toBeTruthy();
    } finally { t.store.flush(); }
  });

  it('writes, changes and removes notes on a page, and aligns symbols (brief 166)', () => {
    const t = fixture();
    try {
      const written = t.call('set_schematic_note', { boardId: 'PCB1', sheetId: 'SCH1', x: 40, y: 20, text: 'Pull-ups for the I2C bus', frame: true });
      expect(written.id).toBe('T1');
      t.call('set_schematic_note', { boardId: 'PCB1', sheetId: 'SCH1', id: 'T1', text: 'Pull-ups: 4k7 each' });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' }).sheet.notes).toEqual([{ id: 'T1', x: 40, y: 20, text: 'Pull-ups: 4k7 each', frame: true }]);
      t.call('remove_schematic_note', { boardId: 'PCB1', sheetId: 'SCH1', ids: ['T1'] });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' }).sheet.notes).toBeUndefined();
      t.call('align_schematic_symbols', { partIds: t.parts, how: 'top' });
      const [a, b] = t.parts.map((id) => t.store.project.parts.find((part) => part.id === id)!.schematic!.y);
      expect(a).toBe(b);
    } finally { t.store.flush(); }
  });

  it('frames a page with its title block, draws shapes on it and moves pages (brief 166)', () => {
    const t = fixture();
    try {
      const framed = t.call('set_schematic_frame', { boardId: 'PCB1', sheetId: 'SCH1', company: 'Robot lab', revision: 'A' });
      expect(framed.frame).toBeNull();
      expect(t.store.project.titleBlock).toEqual({ company: 'Robot lab', revision: 'A' });
      t.call('set_schematic_frame', { boardId: 'PCB1', sheetId: 'SCH1', paper: 'A3', revision: 'B' });
      const read = t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' }).sheet;
      expect(read.frame.paper).toBe('A3');
      expect(t.store.project.titleBlock).toEqual({ company: 'Robot lab', revision: 'B' });
      t.call('set_schematic_frame', { boardId: 'PCB1', sheetId: 'SCH1', remove: true });
      expect(t.call('get_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH1' }).sheet.frame).toBeUndefined();
      expect(t.call('set_schematic_shape', { boardId: 'PCB1', sheetId: 'SCH1', kind: 'arrow', from: [0, 0], to: [100, 0] }).id).toBe('G1');
      t.call('remove_schematic_shapes', { boardId: 'PCB1', sheetId: 'SCH1', ids: ['G1'] });
      for (const name of ['B', 'C']) t.call('create_schematic_sheet', { boardId: 'PCB1', name });
      t.call('move_schematic_sheet', { boardId: 'PCB1', sheetId: 'SCH3', to: 1 });
      expect(t.call('list_schematic_sheets', { boardId: 'PCB1' }).sheets.map((sheet: { name: string }) => sheet.name)).toEqual(['Main schematic', 'C', 'B']);
    } finally { t.store.flush(); }
  });
});
