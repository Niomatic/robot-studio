import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Command } from '@core/commands';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerPcbZoneTools } from './pcbZoneTools';

it('exposes guarded real region commands and native job operations without arbitrary fill injection', async () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-mcp-')));
  store.project = electricalFixture();
  const tools = new Map<string, { parse(value: unknown): any; call(args: any): any; write?: boolean }>();
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: (value) => z.object(options.input ?? {}).parse(value), call: handler, write: options.write });
  const service = { start: vi.fn(() => ({ id: 'ZJOB', status: 'running' })), job: vi.fn(() => ({ id: 'ZJOB', status: 'completed' })), cancel: vi.fn(), status: vi.fn(() => ({ supported: true, version: '10.0.8' })) };
  registerPcbZoneTools(tool, { store, zones: service } as unknown as McpContext, (command: Command) => store.dispatch(command, 'test'));
  const call = (name: string, args: unknown = {}) => { const tool = tools.get(name)!; return tool.call(tool.parse(args)); };
  const scope = { boardId: 'PCB1', projectId: store.project.id };
  const polygon = { outer: [[5, 5], [60, 5], [60, 40], [5, 40]], holes: [] };
  try {
    call('set_pcb_zone', { ...scope, zone: { id: 'ZG', netId: store.project.nets[0].id, layer: 'bottom', polygon }, expected: null });
    const current = call('get_pcb_zones');
    expect(current).toMatchObject({ boardId: 'PCB1', fillStatus: 'unfilled', zones: [{ id: 'ZG', connection: 'thermal' }] });
    expect(current.fill).toBeUndefined();
    expect(call('get_pcb_zones', { includeFill: true }).fill).toBeNull();
    const zone = current.zones[0];
    call('set_pcb_zone_lock', { ...scope, id: 'ZG', locked: true, expected: zone });
    expect(() => call('remove_pcb_zone', { ...scope, id: 'ZG' })).toThrow(/locked/);
    expect(() => call('set_pcb_zone', { ...scope, zone: { ...zone, name: 'Stale' }, expected: zone })).toThrow(/changed/);
    call('set_pcb_keepout', { ...scope, keepout: { id: 'K1', layers: ['top'], polygon, tracks: false, vias: true, pads: false, pours: false }, expected: null });
    expect(store.project.pcb.keepouts?.[0]).toMatchObject({ tracks: false, vias: true, pours: false });
    for (const change of [{ layers: ['inner1'] }, { tracks: false, vias: false, pads: false, pours: false }, { polygon: { outer: [[1, 1], [2, 2], [1, 2], [2, 1]] } }]) expect(() => call('set_pcb_keepout', { ...scope, keepout: { id: 'BAD', layers: ['top'], polygon, ...change } })).toThrow();
    expect(() => call('set_pcb_zone', { ...scope, projectId: 'other', zone })).toThrow(/project changed/);
    expect(call('fill_pcb_zones', scope)).toMatchObject({ status: 'running' });
    expect(service.start).toHaveBeenCalledWith(scope, 'mcp');
    expect(call('get_pcb_zone_fill_job', { id: 'ZJOB' })).toMatchObject({ status: 'completed' });
    call('cancel_pcb_zone_fill', { id: 'ZJOB' });
    expect(service.cancel).toHaveBeenCalledWith('ZJOB');
    expect(tools.has('set_pcb_zone_fill')).toBe(false);
  } finally { store.flush(); }
});
