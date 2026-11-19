import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { ProjectStore } from './store';

let root: string;
afterEach(() => { try { rmSync(root, { recursive: true, force: true }); } catch { /* Windows may hold it a moment */ } });

const fresh = () => {
  root = mkdtempSync(join(tmpdir(), 'robot-store-history-'));
  const store = new ProjectStore(root);
  store.newProject('History', 'test');
  return store;
};

it("keeps the Undo and Redo of each place apart (brief 191)", () => {
  const store = fresh();
  store.dispatch({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1' } as never, 'ui', 'schematic');
  const r = store.project.parts[0].id;
  store.dispatch({ type: 'pcb.board', width: 70, height: 50 } as never, 'ui', 'pcb');
  store.dispatch({ type: 'project.meta', name: 'Renamed' } as never, 'ui', 'project');
  expect(store.state.history).toMatchObject({ schematic: { undo: 1, redo: 0 }, pcb: { undo: 1, redo: 0 }, project: { undo: 1, redo: 0 } });

  // Undo in the schematic takes the part away; the PCB's size and the project's name stay.
  expect(store.undo('ui', 'schematic')).toBe(true);
  expect(store.project.parts.some((part) => part.id === r)).toBe(false);
  expect(store.project.pcb.width).toBe(70);
  expect(store.project.name).toBe('Renamed');
  expect(store.state.history.schematic).toEqual({ undo: 0, redo: 1 });

  // Undo in the PCB goes back to its own last change, not to the schematic's.
  expect(store.undo('ui', 'pcb')).toBe(true);
  expect(store.project.pcb.width).not.toBe(70);
  expect(store.project.name).toBe('Renamed');

  // Redo in the schematic brings the part back on top of what the PCB undid since.
  expect(store.redo('ui', 'schematic')).toBe(true);
  expect(store.project.parts.some((part) => part.id === r)).toBe(true);
  expect(store.undo('ui', 'pcb')).toBe(false);

  // A place with nothing of its own undoes nothing.
  expect(store.undo('ui', 'code')).toBe(false);
});

it('refuses, naming the place, to take back a change another place changed again; undone there first, it goes', () => {
  const store = fresh();
  store.dispatch({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1' } as never, 'ui', 'assembly');
  const r = store.project.parts[0].id;
  // The schematic moves the new part's symbol.
  store.dispatch({ type: 'schematic.move', id: r, x: 300, y: 200, connect: [] } as never, 'ui', 'schematic');
  expect(() => store.undo('ui', 'assembly')).toThrow(/Robot.*changed again in Schematic since\. Undo there first/);
  expect(store.project.parts.some((part) => part.id === r)).toBe(true);
  expect(store.undo('ui', 'schematic')).toBe(true);
  expect(store.undo('ui', 'assembly')).toBe(true);
  expect(store.project.parts.some((part) => part.id === r)).toBe(false);
});

it('undoes the latest change of any place when none is named — as an agent asks', () => {
  const store = fresh();
  store.dispatch({ type: 'pcb.board', width: 80, height: 50 } as never, 'mcp');
  store.dispatch({ type: 'project.meta', name: 'Agent' } as never, 'mcp');
  expect(store.undo('mcp')).toBe(true);
  expect(store.project.name).not.toBe('Agent');
  expect(store.project.pcb.width).toBe(80);
  expect(store.redo('mcp')).toBe(true);
  expect(store.project.name).toBe('Agent');
});
