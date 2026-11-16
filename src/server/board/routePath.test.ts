import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pcbRoutingSource } from '@core/pcbRoutingSource';
import { localEda, type EdaApi } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { BoardService } from './BoardService';
import { addedRouteFindings, type PcbPathInput } from './routePath';

function fixture(eda: EdaApi = localEda) {
  const folder = mkdtempSync(join(tmpdir(), 'robot-path-preflight-'));
  const store = new ProjectStore(folder);
  store.project = electricalFixture();
  store.project.pcb.traces = [];
  store.project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  const board = new BoardService(store, eda, join(folder, 'exports'));
  const path: PcbPathInput = { boardId: 'PCB1', projectId: store.project.id, net: 'SIGNAL', width: .25, stretches: [{ layer: 'inner1', points: [[20, 20], [40, 20]] }] };
  return { store, board, path };
}

describe('guarded incremental PCB routing with the installed EDA core', () => {
  it('uses one physical through-via for repeated in-place layer destinations and existing copper', async () => {
    const { store, board, path } = fixture();
    try {
      path.stretches = [{ layer: 'top', points: [[20, 20], [30, 20]] }, { layer: 'inner1', points: [[30, 20]] }, { layer: 'inner2', points: [[30, 20], [40, 20]] }];
      expect(await board.commitPath(path, 'test')).toMatchObject({ ok: true, result: { vias: ['VI1'] } });
      expect(store.project.pcb.vias).toHaveLength(1);
      expect(await board.commitPath(path, 'test')).toMatchObject({ ok: true, result: { vias: [] } });
      expect(store.project.pcb.vias).toHaveLength(1);
    } finally { store.flush(); }
  });
  it('previews without mutation and commits all layer stretches and vias in one Undo step', async () => {
    const { store, board, path } = fixture();
    try {
      path.stretches = [{ layer: 'inner1', points: [[20, 20], [30, 20]] }, { layer: 'inner2', points: [[30, 20], [40, 20]] }];
      const before = structuredClone(store.project), revision = store.rev;
      expect(await board.checkPath(path)).toMatchObject({ ok: true, stale: false, problems: [] });
      expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
      expect(await board.commitPath(path, 'test')).toMatchObject({ ok: true, stale: false, result: { traces: ['TR1', 'TR2'], vias: ['VI1'] } });
      expect(store.rev).toBe(revision + 1);
      expect(store.project.pcb.traces.map((trace) => trace.layer)).toEqual(['inner1', 'inner2']);
      expect(store.project.pcb.vias[0].at).toEqual([30, 20]);
      expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    } finally { store.flush(); }
  });

  it('honors same-net copper, exact enabled inner layers and through-vias against every layer', async () => {
    const { store, board, path } = fixture();
    try {
      store.project.nets.push({ id: 'OTHER', name: 'OTHER', nodes: [{ partId: store.project.parts[0].id, pinId: 'NC' }, { partId: store.project.parts[1].id, pinId: 'NC' }] });
      store.project.pcb.traces.push({ id: 'Tforeign', netId: 'OTHER', width: .25, layer: 'top', points: [[30, 15], [30, 25]] });
      expect(await board.checkPath(path)).toMatchObject({ ok: true, problems: [] });
      path.stretches[0].layer = 'top';
      const crossing = await board.commitPath(path, 'test');
      expect(crossing.ok).toBe(false); expect(crossing.problems.some((problem) => problem.at?.[0] === 30 && problem.at?.[1] === 20)).toBe(true);
      expect(store.project.pcb.traces).toHaveLength(1);
      path.stretches = [{ layer: 'inner1', points: [[20, 20], [30, 20]] }, { layer: 'inner2', points: [[30, 20], [40, 20]] }];
      expect((await board.checkPath(path)).ok).toBe(false);
      store.project.pcb.traces[0].netId = store.project.nets[0].id;
      expect(await board.checkPath(path)).toMatchObject({ ok: true, problems: [] });
      path.stretches[0].layer = 'inner4';
      await expect(board.checkPath(path)).rejects.toThrow(/not enabled/);
    } finally { store.flush(); }
  });

  it('blocks NPTH, trace-to-edge, via-to-edge and minimum net width violations', async () => {
    const { store, board, path } = fixture();
    try {
      store.project.pcb.holes = [{ id: 'H1', at: [30, 20], diameter: 2 }];
      expect((await board.checkPath(path)).problems.some((problem) => /hole/.test(problem.message))).toBe(true);
      store.project.pcb.holes = [];
      path.stretches = [{ layer: 'top', points: [[20, 20], [.7, 20]] }, { layer: 'bottom', points: [[.7, 20], [20, 20]] }];
      const edgeVia = await board.checkPath(path);
      expect(edgeVia.problems.some((problem) => /copper-to-board-edge/.test(problem.message) && problem.at?.[0] === .7)).toBe(true);
      path.stretches = [{ layer: 'top', points: [[20, 20], [.2, 20]] }];
      expect((await board.checkPath(path)).problems.some((problem) => /board edge/.test(problem.message))).toBe(true);
      path.stretches = [{ layer: 'inner1', points: [[20, 20], [40, 20]] }]; path.width = .15;
      expect((await board.commitPath(path, 'test')).problems).toContainEqual(expect.objectContaining({ kind: 'trace_width' }));
      expect(store.project.pcb.traces).toEqual([]);
    } finally { store.flush(); }
  });

  it('permits safe unfinished work despite an unrelated existing board defect', async () => {
    const { store, board, path } = fixture();
    try {
      store.project.pcb.traces.push({ id: 'existing', netId: store.project.nets[0].id, width: .25, layer: 'top', points: [[20, .2], [40, .2]] });
      path.stretches[0].points = [[20, 20], [25, 20]];
      expect(await board.commitPath(path, 'test')).toMatchObject({ ok: true, stale: false, problems: [] });
      expect(store.project.pcb.traces).toHaveLength(2);
    } finally { store.flush(); }
  });

  it.each(['copper', 'catalog'] as const)('never commits after %s changes while an engine check is running', async (change) => {
    let release!: () => void, started!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const eda: EdaApi = { ...localEda, checkGeometry: async () => { started(); await waiting; return []; } };
    const { store, board, path } = fixture(eda);
    try {
      const expected = pcbRoutingSource(store.project, store.lookup, store.project.nets[0].id);
      const pending = board.commitPath({ ...path, expectedSource: expected }, 'test');
      await ready;
      if (change === 'copper') store.dispatch({ type: 'pcb.trace.add', net: 'SIGNAL', points: [[20, 20], [25, 20]], width: .25 }, 'test');
      else store.project.customModules[0].description = 'Source changed during preflight';
      const before = JSON.stringify(store.project), revision = store.rev;
      release();
      expect(await pending).toMatchObject({ ok: false, stale: true, problems: [] });
      expect(JSON.stringify(store.project)).toBe(before); expect(store.rev).toBe(revision);
    } finally { release(); store.flush(); }
  });

  it('subtracts existing physical findings as a multiset', () => {
    const fault = { identity: 'same physical violation', kind: 'trace', message: 'A real clearance failure', at: [1, 2] as [number, number] };
    expect(addedRouteFindings([fault], [{ ...fault, message: 'Renamed generated copper IDs' }])).toEqual([]);
    expect(addedRouteFindings([fault], [fault, fault])).toEqual([{ kind: 'trace', message: fault.message, at: [1, 2] }]);
    expect(addedRouteFindings([fault], [{ ...fault, identity: 'new physical violation', at: [2, 2] }])).toHaveLength(1);
  });
});
