import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import { projectForBoard } from '@core/boards';
import type { CircuitElement } from '@core/boardCircuit';
import { localEda, type EdaApi } from '../eda/Eda';
import type { McpContext, ToolRegistrar } from '../mcp';
import { BoardService } from '../board/BoardService';
import { ProjectStore } from '../store';
import { registerPcbTools } from './pcbTools';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

function fixture(complete: boolean, additional = true) {
  const root = mkdtempSync(join(tmpdir(), 'robot-pcb-check-'));
  const store = new ProjectStore(root);
  const module = {
    id: 'test.check-header', name: 'Check header', category: 'controller',
    geometry: { primitives: [{ shape: { type: 'box', size: [4, 4, 2] } }] },
    pins: [{ id: 'A', name: 'A', kind: 'io', pos: [0, 0] }],
  };
  store.defineLibraryModule(module);
  const boardId = additional ? String(store.dispatch({ type: 'board.create', name: 'Secondary' }, 'test').id) : 'PCB1';
  const parts = [10, 30].map((x) => {
    const id = String(store.dispatch({ type: 'part.add', moduleId: module.id, boardId, position: [0, 0, 0] }, 'test').id);
    store.dispatch({ type: 'pcb.place', boardId, partId: id, x, y: 10 }, 'test');
    return id;
  });
  store.dispatch({ type: 'net.connect', name: 'SIGNAL', pins: parts.map((partId) => ({ partId, pinId: 'A' })) }, 'test');
  store.dispatch({ type: 'pcb.trace.add', boardId, net: 'SIGNAL', points: [[10, 10], [complete ? 30 : 15, 10]] }, 'test');
  const started = deferred();
  const finish = deferred();
  let checked: CircuitElement[] = [];
  const eda: EdaApi = { ...localEda, check: async (circuit: CircuitElement[]) => {
    checked = circuit;
    started.resolve();
    await finish.promise;
    return [];
  } };
  let check!: (args: { boardId?: string }) => Promise<{
    source: { projectId: string; revision: number; boardId: string; catalogHash: string };
    stale: boolean; ok: boolean; unrouted: unknown[]; problems: unknown[];
  }>;
  const tool: ToolRegistrar = (name, _options, handler) => {
    if (name === 'check_pcb') check = handler as typeof check;
  };
  registerPcbTools(tool, { store, board: new BoardService(store, eda, join(root, 'exports')) } as McpContext, (cmd) => store.dispatch(cmd, 'test'));
  return { store, module, boardId, parts, check, started: started.promise, finish: finish.resolve, get checked() { return checked; } };
}

describe('check_pcb source consistency', () => {
  it('keeps the original open connections when routing changes during the check', async () => {
    const t = fixture(false);
    try {
      const revision = t.store.rev;
      const pending = t.check({ boardId: t.boardId });
      await t.started;
      t.store.dispatch({ type: 'pcb.trace.add', boardId: t.boardId, net: 'SIGNAL', points: [[15, 10], [30, 10]] }, 'test');
      expect(ratsnest(projectForBoard(t.store.project, t.boardId), t.store.lookup)).toHaveLength(0);
      t.finish();
      const result = await pending;
      expect(result).toMatchObject({ source: { projectId: t.store.project.id, revision, boardId: t.boardId }, stale: true, ok: false, problems: [] });
      expect(result.unrouted).toHaveLength(1);
      expect(t.checked.filter((item) => item.type === 'source_component').map((item) => item.name)).toEqual(t.parts);
    } finally { t.finish(); t.store.flush(); }
  });

  it('retains frozen pad geometry and refuses a pass when a used library changes without a project revision', async () => {
    const t = fixture(true);
    try {
      const revision = t.store.rev;
      const pending = t.check({ boardId: t.boardId });
      await t.started;
      t.store.defineLibraryModule({ ...t.module, pins: [{ ...t.module.pins[0], pos: [10, 0] }] });
      expect(t.store.rev).toBe(revision);
      expect(ratsnest(projectForBoard(t.store.project, t.boardId), t.store.lookup)).toHaveLength(1);
      t.finish();
      const result = await pending;
      expect(result).toMatchObject({ source: { revision, boardId: t.boardId }, stale: true, ok: false, problems: [], unrouted: [] });
    } finally { t.finish(); t.store.flush(); }
  });

  it('passes an unchanged primary board with explicit provenance when boardId is omitted', async () => {
    const t = fixture(true, false);
    try {
      const pending = t.check({});
      await t.started;
      t.finish();
      expect(await pending).toMatchObject({ source: { projectId: t.store.project.id, revision: t.store.rev, boardId: 'PCB1' }, stale: false, ok: true, problems: [], unrouted: [] });
    } finally { t.finish(); t.store.flush(); }
  });
});
