import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerSchematicWriteTools } from './schematicWriteTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-write-tools-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const writes: string[] = [];
  const tool: ToolRegistrar = (name, options, handler) => {
    handlers.set(name, handler as (args: Record<string, unknown>) => unknown);
    if (options.write) writes.push(name);
  };
  registerSchematicWriteTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'test'));
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, writes, call };
}

it('writes a page in one call — previewed first, stored as one Undo step — and says how it reads (brief 193)', () => {
  const { store, writes, call } = fixture();
  expect(writes).toEqual(['write_schematic_page']);
  const page = {
    boardId: 'PCB1',
    parts: [{ module: 'controller.esp32-devkit-v1', key: 'MCU', at: { x: 600, y: 200 } }, { module: 'std.r.0603.10k.1pct', key: 'PULLUP' }, { module: 'std.c.0603.100n.50v.x7r', key: 'DECOUPLE' }],
    nets: [{ name: 'BOOT_PIN', pins: ['MCU.D4', 'PULLUP.1'] }, { name: '+3V3', pins: ['MCU.3V3', 'PULLUP.2', 'DECOUPLE.1'] }, { name: 'GND', pins: ['MCU.GND', 'DECOUPLE.2'] }],
  };
  const before = store.project;
  const preview = call('write_schematic_page', { ...page, preview: true });
  expect(preview).toMatchObject({ preview: true, stored: false, keys: { MCU: 'U1', PULLUP: 'R1', DECOUPLE: 'C1' } });
  expect(preview.review.numbers.symbols).toBe(3);
  expect(store.project).toBe(before);
  const written = call('write_schematic_page', page);
  expect(written.keys).toEqual(preview.keys);
  expect(written.placed).toEqual(preview.placed);
  expect(written.review.counts.error).toBe(0);
  expect(store.project.parts.map((part) => part.id).sort()).toEqual(['C1', 'R1', 'U1']);
  // One step: Undo takes the whole page back.
  store.undo('test');
  expect(store.project.parts).toEqual([]);
  // The review on its own, with what each rule looks for in the tool's description.
  store.redo('test');
  expect(call('review_schematic_sheet', { boardId: 'PCB1' })).toMatchObject({ boardId: 'PCB1', counts: { error: 0 } });
});
