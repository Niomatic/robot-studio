import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ProjectStore } from '../store';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pcbConfigurationPatchSchema, registerPcbConfigurationTools } from './pcbConfigurationTools';
import { registerWindowTools } from './windowTools';
import { registerPcbTools } from './pcbTools';

it('exposes shared settings/history/persistence and UI 3D navigation through the same MCP command path', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pcb-configuration-')));
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, options, handler) => { handlers.set(name, handler); };
  const ctx = { store } as McpContext;
  registerPcbConfigurationTools(tool, ctx, (command) => store.dispatch(command, 'mcp'));
  registerWindowTools(tool, ctx);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args);
  try {
    const before = call('get_pcb_configuration');
    expect(before.units).toBe('mm');
    expect(pcbConfigurationPatchSchema.safeParse({ units: 'mil' }).success).toBe(true);
    expect(pcbConfigurationPatchSchema.safeParse({ units: 'cm' }).success).toBe(false);
    call('set_pcb_configuration', { projectId: before.projectId, configuration: { units: 'mil', stackup: { copperLayers: 4, thickness: 1.2 }, holes: [{ id: 'H1', at: [5, 5], diameter: 3.2 }] }, expected: { units: 'mm', stackup: { copperLayers: 2, thickness: 1.6 }, holes: [] } });
    call('set_ui_state', { workspace: 'pcb', pcbView: { mode: '3d', activeLayer: 'inner2', xray: true } });
    expect(call('get_ui_state').pcbView).toMatchObject({ mode: '3d', activeLayer: 'inner2', xray: true });
    store.undo('test');
    expect(call('get_pcb_configuration').copperLayers).toEqual(['top', 'bottom']);
    expect(call('get_pcb_configuration').units).toBe('mm');
    expect(call('get_ui_state').pcbView.activeLayer).toBe('top');
    store.redo('test'); store.flush();
    const expected = call('get_pcb_configuration');
    expect(expected.units).toBe('mil');
    store.openFile(store.filePath, 'test');
    expect(call('get_pcb_configuration')).toEqual(expected);
    const read = call('get_pcb_configuration'); read.holes[0].at[0] = 99;
    expect(call('get_pcb_configuration').holes[0].at[0]).toBe(5);
    expect(() => call('set_pcb_configuration', { projectId: before.projectId, configuration: { holes: [] }, expected: { holes: [] } })).toThrow(/changed/);
  } finally { store.flush(); }
});

it('exposes a guarded multilayer trace gesture as one real MCP history operation', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pcb-path-')));
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, options, handler) => { handlers.set(name, handler); };
  registerPcbTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'mcp'));
  try {
    store.defineLibraryModule({ id: 'test.header', name: 'Test header', category: 'connector', geometry: { primitives: [{ shape: { type: 'box', size: [2, 2, 2] } }] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] });
    const parts = [10, 30].map((x) => {
      const id = String(store.dispatch({ type: 'part.add', moduleId: 'test.header' }, 'test').id);
      store.dispatch({ type: 'pcb.place', partId: id, x, y: 10 }, 'test'); return id;
    });
    store.dispatch({ type: 'net.connect', name: 'SIGNAL', pins: parts.map((partId) => ({ partId, pinId: '1' })) }, 'test');
    const remoteBoard = String(store.dispatch({ type: 'board.create', name: 'Remote' }, 'test').id);
    const remote = String(store.dispatch({ type: 'part.add', moduleId: 'test.header', boardId: remoteBoard }, 'test').id);
    store.dispatch({ type: 'pcb.place', boardId: remoteBoard, partId: remote, x: 10, y: 10 }, 'test');
    store.dispatch({ type: 'net.connect', name: 'SIGNAL', pins: [...parts, remote].map((partId) => ({ partId, pinId: '1' })) }, 'test');
    store.dispatch({ type: 'pcb.configure', configuration: { stackup: { copperLayers: 4 } } }, 'test');
    const source = handlers.get('get_pcb_route_source')!({ net: 'SIGNAL' });
    handlers.get('add_pcb_path')!({ projectId: source.projectId, net: source.netId, expectedSource: source.expectedSource, stretches: [{ layer: 'top', points: [[10, 10], [20, 10]] }, { layer: 'inner1', points: [[20, 10], [30, 10]] }] });
    expect(store.project.pcb.traces.map((trace) => trace.layer)).toEqual(['top', 'inner1']); expect(store.project.pcb.vias).toHaveLength(1);
    store.undo('test'); expect(store.project.pcb.traces).toEqual([]); expect(store.project.pcb.vias).toEqual([]);
    store.redo('test'); expect(store.project.pcb.traces).toHaveLength(2); expect(store.project.pcb.vias).toHaveLength(1);
    const before = structuredClone(store.project.pcb);
    expect(() => handlers.get('remove_pcb_traces')!({ ids: [], expected: {} })).toThrow(/nonempty/);
    expect(() => handlers.get('remove_pcb_traces')!({ expected: {} })).toThrow(/nonempty/);
    handlers.get('remove_pcb_traces')!({ ids: [] });
    expect(store.project.pcb).toEqual(before);
  } finally { store.flush(); }
});
