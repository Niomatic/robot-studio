import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';

it('keeps placement locks through atomic Undo/Redo, save/reopen and a later explicit unlock', () => {
  const directory = mkdtempSync(join(tmpdir(), 'robot-pcb-placement-lock-'));
  const store = new ProjectStore(directory); store.project = electricalFixture();
  const id = store.project.parts[0].id, before = structuredClone(store.project.pcb.placements[id]);
  store.dispatch({ type: 'pcb.placement.lock', boardId: 'PCB1', partId: id, locked: true, expected: before }, 'test');
  expect(store.project.pcb.placements[id]).toEqual({ ...before, locked: true });
  expect(store.undo('test')).toBe(true);
  expect(store.project.pcb.placements[id]).toEqual(before);
  expect(store.redo('test')).toBe(true);
  store.flush();
  const reopened = new ProjectStore(directory);
  expect(reopened.project.pcb.placements[id]).toEqual({ ...before, locked: true });
  expect(() => reopened.dispatch({ type: 'pcb.place', partId: id, x: before.x + 1, y: before.y }, 'test')).toThrow(/locked/);
  reopened.dispatch({ type: 'pcb.placement.lock', partId: id, locked: false, expected: { ...before, locked: true } }, 'test');
  reopened.dispatch({ type: 'pcb.place', partId: id, x: before.x + 1, y: before.y }, 'test');
  expect(reopened.project.pcb.placements[id].x).toBe(before.x + 1);
  reopened.flush();
});

it('stores all-component locking as one Undo step and retains every lock through reopen', () => {
  const directory = mkdtempSync(join(tmpdir(), 'robot-pcb-bulk-placement-lock-'));
  const store = new ProjectStore(directory); store.project = electricalFixture();
  const expected = structuredClone(store.project.pcb.placements), copper = structuredClone({ traces: store.project.pcb.traces, vias: store.project.pcb.vias });
  store.dispatch({ type: 'pcb.placements.lock', projectId: store.project.id, boardId: 'PCB1', locked: true, expected }, 'test');
  expect(Object.values(store.project.pcb.placements).every((placement) => placement.locked)).toBe(true);
  expect(store.undo('test')).toBe(true); expect(store.project.pcb.placements).toEqual(expected);
  expect(store.redo('test')).toBe(true);
  const revision = store.rev;
  expect(() => store.dispatch({ type: 'pcb.placements.lock', locked: false, expected }, 'test')).toThrow(/changed since/);
  expect(store.rev).toBe(revision); store.flush();
  const reopened = new ProjectStore(directory);
  expect(Object.values(reopened.project.pcb.placements).every((placement) => placement.locked)).toBe(true);
  expect({ traces: reopened.project.pcb.traces, vias: reopened.project.pcb.vias }).toEqual(copper);
  const partId = reopened.project.parts[1].id, placement = reopened.project.pcb.placements[partId];
  expect(() => reopened.dispatch({ type: 'pcb.place', partId, x: placement.x + 1, y: placement.y }, 'test')).toThrow(/locked/);
  reopened.dispatch({ type: 'pcb.placements.lock', locked: false, expected: structuredClone(reopened.project.pcb.placements) }, 'test');
  expect(Object.values(reopened.project.pcb.placements).every((placement) => !placement.locked)).toBe(true);
  reopened.dispatch({ type: 'pcb.place', partId, x: placement.x + 1, y: placement.y }, 'test');
  expect(reopened.project.pcb.placements[partId].x).toBe(placement.x + 1); reopened.flush();
});
