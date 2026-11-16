import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { PCB_ROUTE_OPERATIONS } from '@core/pcbView';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerWindowTools } from './windowTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pcb-window-preferences-')));
  store.project = electricalFixture();
  const [positive, negative] = ['POSITIVE', 'NEGATIVE'];
  store.project.nets = [positive, negative].map((id, i) => ({ id, name: id, nodes: store.project.parts.map((part) => ({ partId: part.id, pinId: i ? 'NC' : 'SIG' })) }));
  store.project.pcb.traces = [];
  store.dispatch({ type: 'pcb.configure', configuration: { routing: { pairs: [{ id: 'DP1', name: 'Data', positiveNetId: positive, negativeNetId: negative, width: .25, gap: .2, viaGap: .3 }], lengthTargets: [], pairTargets: [{ pairId: 'DP1', skew: { target: -.4, tolerance: .05 } }] } } }, 'test');
  const tools = new Map<string, { parse(value: unknown): any; call(args: any): any }>();
  const tool: ToolRegistrar = (name, options, handler) => tools.set(name, { parse: (value) => z.object(options.input ?? {}).parse(value), call: handler });
  registerWindowTools(tool, { store } as McpContext);
  const set = (value: unknown) => { const tool = tools.get('set_ui_state')!; return tool.call(tool.parse(value)); };
  return { store, set };
}

it('exposes every native operation, pair and tuning preference through the same board-scoped UI state', () => {
  const { store, set } = fixture();
  try {
    const before = structuredClone(store.project), revision = store.rev;
    const preferences = { routingPanel: 'tuning', routeOperation: 'tune-skew', routePairId: 'DP1', routeTarget: -.4, routeTolerance: .05, routeSpacing: .8, routeMinAmplitude: .4, routeMaxAmplitude: 8, zoneTool: 'keepout', zonesPanel: true, selectedRegion: null };
    set({ workspace: 'pcb', boardId: 'PCB1', pcbView: preferences });
    expect(store.ui.pcbView).toMatchObject(preferences);
    for (const routeOperation of PCB_ROUTE_OPERATIONS) {
      set({ pcbView: { routeOperation } });
      expect(store.ui.pcbView?.routeOperation).toBe(routeOperation);
    }
    set({ pcbView: { routeTarget: null, routePairId: null } });
    expect(store.ui.pcbView).toMatchObject({ routeTarget: null, routePairId: null });
    expect(store.project).toEqual(before);
    expect(store.rev).toBe(revision);
    set({ pcbView: { routingPanel: null } });
    expect(store.ui.pcbView?.routingPanel).toBeNull();
  } finally { store.flush(); }
});

it('rejects unsupported or invalid preferences and lets canonical board validation reject unknown pairs', () => {
  const { store, set } = fixture();
  try {
    const before = structuredClone(store.ui.pcbView);
    for (const pcbView of [{ routingPanel: 'unrelated' }, { routeOperation: 'fake-router' }, { routeTarget: Infinity }, { routeTarget: -100001 }, { routeSpacing: 0 }, { routeTolerance: NaN }, { routeMinAmplitude: -.5 }, { routeMaxAmplitude: 1001 }, { routeTargetMm: 15 }]) {
      expect(() => set({ pcbView })).toThrow();
    }
    expect(() => set({ pcbView: { routePairId: 'missing' } })).toThrow(/pair on this board/);
    expect(store.ui.pcbView).toEqual(before);
  } finally { store.flush(); }
});
