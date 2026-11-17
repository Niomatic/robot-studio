import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { BoardService } from './BoardService';

function fixture() {
  const folder = mkdtempSync(join(tmpdir(), 'robot-copper-size-'));
  const store = new ProjectStore(folder);
  store.project = electricalFixture();
  const netId = store.project.nets.find((net) => net.name === 'SIGNAL')!.id;
  store.project.pcb.traces = [{ id: 'TR1', netId, layer: 'top', width: .25, points: [[20, 20], [40, 20]] }];
  store.project.pcb.vias = [{ id: 'VI1', netId, at: [40, 20], drill: .4, diameter: .8 }];
  return { store, board: new BoardService(store, localEda, join(folder, 'exports')) };
}

describe('the size of existing copper (brief 152)', () => {
  it('previews without storing, then widens a track in one Undo step', async () => {
    const { store, board } = fixture();
    try {
      const before = structuredClone(store.project), revision = store.rev, expected = before.pcb.traces[0];
      expect(await board.updateCopper({ projectId: before.id, id: 'TR1', width: .5, expected })).toMatchObject({ ok: true, stale: false, problems: [] });
      expect(store.project).toEqual(before);
      expect(await board.updateCopper({ projectId: before.id, id: 'TR1', width: .5, expected }, 'test')).toMatchObject({ ok: true, result: { id: 'TR1', width: .5 } });
      expect(store.rev).toBe(revision + 1);
      expect(store.project.pcb.traces[0]).toMatchObject({ width: .5, points: [[20, 20], [40, 20]] });
      expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    } finally { store.flush(); }
  });

  it('refuses a width that would touch foreign copper, and stores nothing', async () => {
    const { store, board } = fixture();
    try {
      store.project.nets.push({ id: 'OTHER', name: 'OTHER', nodes: [{ partId: store.project.parts[0].id, pinId: 'NC' }, { partId: store.project.parts[1].id, pinId: 'NC' }] });
      store.project.pcb.traces.push({ id: 'TR2', netId: 'OTHER', layer: 'top', width: .25, points: [[20, 21], [40, 21]] });
      const before = structuredClone(store.project);
      const wide = await board.updateCopper({ id: 'TR1', width: 1.5 }, 'test');
      expect(wide.ok).toBe(false); expect(wide.problems.length).toBeGreaterThan(0);
      expect(store.project).toEqual(before);
      expect(await board.updateCopper({ id: 'TR1', width: .3 }, 'test')).toMatchObject({ ok: true });
    } finally { store.flush(); }
  });

  it('says a stale record and a width under the net rule are problems, not errors', async () => {
    const { store, board } = fixture();
    try {
      const old = { ...store.project.pcb.traces[0], width: .3 };
      expect(await board.updateCopper({ id: 'TR1', width: .5, expected: old }, 'test')).toMatchObject({ ok: false, stale: true });
      const thin = await board.updateCopper({ id: 'TR1', width: .1 }, 'test');
      expect(thin.ok).toBe(false); expect(thin.problems[0]).toMatchObject({ kind: 'trace_width' });
      expect(store.project.pcb.traces[0].width).toBe(.25);
    } finally { store.flush(); }
  });

  it('changes a via’s copper and hole, and refuses fields of the other kind', async () => {
    const { store, board } = fixture();
    try {
      expect(await board.updateCopper({ id: 'VI1', diameter: 1, drill: .5 }, 'test')).toMatchObject({ ok: true, result: { diameter: 1, drill: .5 } });
      expect(store.project.pcb.vias[0]).toMatchObject({ at: [40, 20], diameter: 1, drill: .5 });
      await expect(board.updateCopper({ id: 'VI1', width: .5 }, 'test')).rejects.toThrow(/width belongs to a track/);
      await expect(board.updateCopper({ id: 'TR1', drill: .5 }, 'test')).rejects.toThrow(/belong to a via/);
      expect(() => applyCommand(store.project, { type: 'pcb.copper.set', id: 'VI1', diameter: .6, drill: .5 }, store.lookup)).toThrow(/0.2 mm wider than the hole/);
      expect(() => applyCommand(store.project, { type: 'pcb.copper.set', id: 'TR9', width: .3 }, store.lookup)).toThrow(/not on this board/);
    } finally { store.flush(); }
  });
});
