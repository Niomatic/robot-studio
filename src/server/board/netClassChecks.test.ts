import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { locateKicad } from '../kicad/locator';
import { ProjectStore } from '../store';
import { BoardService } from './BoardService';

function fixture(minWidth = .25) {
  const dir = mkdtempSync(join(tmpdir(), 'robot-netclass-check-')), store = new ProjectStore(dir);
  store.project = electricalFixture();
  store.project.pcb.netClasses = { classes: [{ id: 'DATA', name: 'Control', minWidth, trackWidth: .4, maxWidth: .6, clearance: .3 }], assignments: [{ netId: store.project.nets[0].id, classId: 'DATA' }] };
  return { store, board: new BoardService(store, localEda, join(dir, 'exports')) };
}

it('invalidates native checking when only a class limit changes and circuit geometry remains identical', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const { store, board } = fixture();
  try {
    expect(await board.check()).toEqual([]);
    const original = boardCircuit(store.project, store.lookup), classes = structuredClone(store.project.pcb.netClasses!);
    classes.classes[0].minWidth = .3;
    store.dispatch({ type: 'pcb.configure', configuration: { netClasses: classes } }, 'test');
    expect(boardCircuit(store.project, store.lookup)).toEqual(original);
    expect((await board.check()).some((finding) => /width/.test(finding.kind + finding.message))).toBe(true);
    expect(store.undo('test')).toBe(true);
    expect(await board.check()).toEqual([]);
  } finally { store.flush(); }
}, 120000);

it('checks manual class paths natively, permits legal widths below preference and rejects above the maximum', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const { store, board } = fixture(.15);
  store.project.pcb.traces = [];
  const path = { projectId: store.project.id, boardId: 'PCB1', net: 'SIGNAL', stretches: [{ layer: 'top' as const, points: [[20, 20], [40, 20]] }] };
  try {
    expect(await board.commitPath({ ...path, width: .2 }, 'test')).toMatchObject({ ok: true, problems: [] });
    expect(store.project.pcb.traces[0].width).toBe(.2);
    expect(store.undo('test')).toBe(true);
    expect(await board.commitPath({ ...path, width: .7 }, 'test')).toMatchObject({ ok: false, problems: [{ kind: 'trace_width' }] });
    expect(store.project.pcb.traces).toHaveLength(0);
    expect(await board.commitPath(path, 'test')).toMatchObject({ ok: true, problems: [] });
    expect(store.project.pcb.traces[0].width).toBe(.4);
  } finally { store.flush(); }
}, 120000);
