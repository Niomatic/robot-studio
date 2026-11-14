import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardLayout } from '@core/boards';
import { issueKey } from '@core/diagnostics';
import { boardIssues } from '@core/boardChecks';
import type { CircuitElement, RouteRequest } from '@core/boardCircuit';
import type { EdaApi } from '../eda/Eda';
import { localEda } from '../eda/Eda';
import { KicadService } from '../kicad/KicadService';
import { ProjectStore } from '../store';
import { BoardService } from './BoardService';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'robot-multi-board-'));
  const store = new ProjectStore(root);
  const boardId = String(store.dispatch({ type: 'board.create', name: 'Power board', width: 60, height: 40 }, 'test').id);
  const parts = ['PCB1', 'PCB1', boardId, boardId].map((boardId) => String(store.dispatch({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000', boardId }, 'test').id));
  store.dispatch({ type: 'net.connect', pins: parts.map((partId) => ({ partId, pinId: '1' })), name: 'CABLE_SIGNAL' }, 'test');
  parts.forEach((partId, i) => store.dispatch({ type: 'pcb.place', boardId: i < 2 ? 'PCB1' : boardId, partId, x: i % 2 ? 35 : 15, y: 20 }, 'test'));
  return { root, store, boardId, parts };
}

describe('independent board integration', () => {
  it('clears a deleted board from shared UI state and preserves its parts through undo', () => {
    const t = fixture();
    try {
      t.store.setUi({ workspace: 'schematic', boardId: t.boardId }, 'test');
      t.store.dispatch({ type: 'board.remove', id: t.boardId }, 'test');
      expect(t.store.ui.boardId).toBeNull();
      expect(t.store.project.parts).toHaveLength(4);
      t.store.undo('test');
      expect(boardLayout(t.store.project, t.boardId).placements[t.parts[2]]).toBeDefined();
    } finally { t.store.flush(); }
  });
  it('routes and checks only the selected board, keeping the primary copper untouched', async () => {
    const t = fixture();
    let job: RouteRequest | undefined;
    let checked: CircuitElement[] = [];
    const eda: EdaApi = { ...localEda, route: async (input) => {
      job = input;
      return { traces: [{ net: input.nets[0].name, layer: 'top', width: 0.25, points: [[10, 20], [30, 20]] }], vias: [], ms: 1 };
    }, check: async (circuit) => { checked = circuit; return []; } };
    try {
      const primary = JSON.stringify(t.store.project.pcb);
      await new BoardService(t.store, eda, join(t.root, 'exports')).autoroute('test', t.boardId);
      expect(job!.parts.map((part) => part.id)).toEqual(t.parts.slice(2));
      expect(job!.nets[0].nodes.every((node) => t.parts.slice(2).some((part) => node.startsWith(`${part}.`)))).toBe(true);
      expect(checked.filter((element) => element.type === 'source_component').map((element) => element.name)).toEqual(t.parts.slice(2));
      expect(JSON.stringify(t.store.project.pcb)).toBe(primary);
      expect(boardLayout(t.store.project, t.boardId).traces).toHaveLength(1);
      const issues = boardIssues(t.store.project, t.store.lookup);
      expect(issues.filter((issue) => issue.code === 'pcb.unrouted').every((issue) => issue.boardId === t.boardId)).toBe(true);
      expect(issueKey({ severity: 'error', code: 'pcb.short', message: 'Short', boardId: 'PCB1' })).not.toBe(issueKey({ severity: 'error', code: 'pcb.short', message: 'Short', boardId: t.boardId }));
    } finally { t.store.flush(); }
  });

  it('exports board-specific native schematics with local cable-net endpoints only', async () => {
    const t = fixture();
    try {
      const kicad = new KicadService(t.store, localEda, join(t.root, 'exports'));
      const exported = await kicad.exportSchematic(t.boardId);
      const text = readFileSync(exported.path, 'utf8');
      expect(exported.source.boardId).toBe(t.boardId);
      expect(exported.stale).toBe(false);
      expect(text).toContain(`(property "Reference" "${t.parts[2]}"`);
      expect(text).toContain(`(property "Reference" "${t.parts[3]}"`);
      expect(text).not.toContain(`(property "Reference" "${t.parts[0]}"`);
      expect(text).not.toContain(`(property "Reference" "${t.parts[1]}"`);
      expect(text).toContain('CABLE_SIGNAL');
      await expect(kicad.exportSchematic('missing')).rejects.toThrow('does not exist');
    } finally { t.store.flush(); }
  }, 30_000);
});
