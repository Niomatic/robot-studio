import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProjectStore } from '../server/store';
import { boardCircuit, routeRequest } from './boardCircuit';
import { boardLayout, boardOfPart, interBoardNets, partsForBoard, projectBoards, projectForBoard } from './boards';
import { applyCommand, type Command } from './commands';
import { pcbPads, ratsnest } from './pcb';
import { createProject, makeLookup, normalizeProject } from './project';
import type { Project } from './types';

function fixture() {
  let project = createProject('Two controller boards');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, () => undefined);
    project = outcome.project;
    return outcome.result;
  };
  run({ type: 'module.define', module: {
    id: 'test.header', name: 'Two-pin header', category: 'controller',
    geometry: { primitives: [{ shape: { type: 'box', size: [4, 6, 2] } }] },
    pins: [{ id: 'A', name: 'A', kind: 'io', pos: [0, 0] }, { id: 'B', name: 'B', kind: 'io', pos: [0, 2.54] }],
  } });
  const ids = Array.from({ length: 4 }, () => String(run({ type: 'part.add', moduleId: 'test.header', position: [0, 0, 0] }).id));
  return { run, ids, get project() { return project; }, lookup: (id: string) => project.customModules.find((def) => def.id === id) };
}

function twoBoards() {
  const t = fixture();
  const second = String(t.run({ type: 'board.create', name: 'Motor controller', width: 70, height: 50 }).id);
  t.run({ type: 'board.assign', partIds: t.ids.slice(0, 2), boardId: 'PCB1' });
  t.run({ type: 'board.assign', partIds: t.ids.slice(2), boardId: second });
  for (const [index, id] of t.ids.entries()) t.run({ type: 'pcb.place', partId: id, boardId: index < 2 ? 'PCB1' : second, x: 10 + (index % 2) * 25, y: 15 });
  return { ...t, get project() { return t.project; }, second };
}

describe('electrical board ownership', () => {
  it('opens legacy single-board projects without duplicating their canonical copper', () => {
    const t = fixture();
    t.run({ type: 'pcb.place', partId: t.ids[0], x: 10, y: 10 });
    const raw = JSON.parse(JSON.stringify(t.project)) as Project;
    delete raw.boards;
    for (const part of raw.parts) delete part.boardId;
    const reopened = normalizeProject(raw);
    expect(projectBoards(reopened)).toEqual([{ id: 'PCB1', name: 'Main board' }]);
    expect(boardLayout(reopened)).toBe(reopened.pcb);
    expect(projectBoards(reopened)[0].pcb).toBeUndefined();
    expect(boardOfPart(reopened, t.ids[0])).toBe('PCB1');
    expect(boardOfPart(reopened, t.ids[1])).toBeNull();
  });

  it('keeps board layouts, copper and routing inputs independent while sharing one net graph', () => {
    const t = twoBoards();
    t.run({ type: 'net.connect', name: 'BUS', pins: t.ids.map((partId) => ({ partId, pinId: 'A' })) });
    for (const boardId of ['PCB1', t.second]) {
      t.run({ type: 'pcb.trace.add', boardId, net: 'BUS', points: [[10, 15], [35, 15]], width: 0.25 });
      t.run({ type: 'pcb.via.add', boardId, net: 'BUS', at: [20, 15] });
    }
    expect(boardLayout(t.project).width).toBe(100);
    expect(boardLayout(t.project, t.second).width).toBe(70);
    expect(boardLayout(t.project)).not.toBe(boardLayout(t.project, t.second));
    expect(t.project.nets).toHaveLength(1);
    expect(t.project.nets[0].nodes).toHaveLength(4);
    const view = projectForBoard(t.project, t.second);
    expect(view.parts.map((part) => part.id)).toEqual(t.ids.slice(2));
    expect(view.nets[0].nodes.map((node) => node.partId)).toEqual(t.ids.slice(2));
    expect(pcbPads(view, t.lookup)).toHaveLength(4);
    expect(pcbPads(t.project, t.lookup, t.second)).toEqual(pcbPads(view, t.lookup));
    expect(ratsnest(view, t.lookup)).toEqual([]);
    expect(routeRequest(t.project, t.lookup, t.second).nets[0].nodes).toEqual(t.ids.slice(2).map((id) => `${id}.A`));
    expect(boardCircuit(view, t.lookup).filter((item) => item.type === 'source_component').map((item) => item.name)).toEqual(t.ids.slice(2));
    t.run({ type: 'pcb.trace.clear', boardId: t.second });
    expect(boardLayout(t.project, t.second).traces).toEqual([]);
    expect(boardLayout(t.project).traces).toHaveLength(1);
    expect(boardLayout(t.project).vias).toHaveLength(1);
  });

  it('derives shared-net wire bundles including off-board pins without inventing connector parts', () => {
    const t = twoBoards();
    const loose = String(t.run({ type: 'part.add', moduleId: 'test.header', position: [0, 0, 0] }).id);
    t.run({ type: 'net.connect', name: 'SIGNAL', pins: [t.ids[0], t.ids[2], loose].map((partId) => ({ partId, pinId: 'A' })) });
    expect(interBoardNets(t.project)).toEqual([{ netId: t.project.nets[0].id, name: 'SIGNAL', endpoints: [
      { boardId: 'PCB1', pins: [{ partId: t.ids[0], pinId: 'A' }] },
      { boardId: t.second, pins: [{ partId: t.ids[2], pinId: 'A' }] },
      { boardId: null, pins: [{ partId: loose, pinId: 'A' }] },
    ] }]);
    expect(partsForBoard(t.project, null).map((part) => part.id)).toEqual([loose]);
    expect(t.project.parts).toHaveLength(5);
  });

  it('adds a sheet member atomically and keeps automatic placement on that board', () => {
    const t = twoBoards();
    const added = String(t.run({ type: 'part.add', moduleId: 'test.header', boardId: t.second, position: [0, 0, 0] }).id);
    expect(boardOfPart(t.project, added)).toBe(t.second);
    const before = JSON.stringify(t.project.pcb);
    t.run({ type: 'pcb.autoplace', boardId: t.second });
    expect(boardLayout(t.project, t.second).placements[added]).toBeDefined();
    expect(JSON.stringify(t.project.pcb)).toBe(before);
    expect(() => t.run({ type: 'part.add', moduleId: 'test.header', boardId: 'missing' })).toThrow('does not exist');
  });

  it('retargets merged nets and removes deleted-net copper on every board', () => {
    const t = twoBoards();
    for (const [index, boardId] of ['PCB1', t.second].entries()) {
      const pair = t.ids.slice(index * 2, index * 2 + 2);
      const name = `NET_${index}`;
      t.run({ type: 'net.connect', name, pins: pair.map((partId) => ({ partId, pinId: 'A' })) });
      t.run({ type: 'pcb.trace.add', boardId, net: name, points: [[10, 15], [35, 15]] });
      t.run({ type: 'pcb.via.add', boardId, net: name, at: [20, 15] });
    }
    t.run({ type: 'net.connect', pins: [t.ids[1], t.ids[2]].map((partId) => ({ partId, pinId: 'A' })) });
    const id = t.project.nets[0].id;
    expect(t.project.nets).toHaveLength(1);
    for (const boardId of ['PCB1', t.second]) expect([...boardLayout(t.project, boardId).traces, ...boardLayout(t.project, boardId).vias].every((copper) => copper.netId === id)).toBe(true);
    t.run({ type: 'net.remove', net: id });
    for (const boardId of ['PCB1', t.second]) expect([boardLayout(t.project, boardId).traces.length, boardLayout(t.project, boardId).vias.length]).toEqual([0, 0]);
  });

  it('clears affected local copper on reassignment/removal and preserves other boards', () => {
    const t = twoBoards();
    t.run({ type: 'net.connect', name: 'BUS', pins: t.ids.map((partId) => ({ partId, pinId: 'A' })) });
    for (const boardId of ['PCB1', t.second]) t.run({ type: 'pcb.trace.add', boardId, net: 'BUS', points: [[10, 15], [35, 15]] });
    t.run({ type: 'board.assign', boardId: null, partIds: [t.ids[2]] });
    expect(boardOfPart(t.project, t.ids[2])).toBeNull();
    expect(boardLayout(t.project, t.second).placements[t.ids[2]]).toBeUndefined();
    expect(boardLayout(t.project, t.second).traces).toEqual([]);
    expect(boardLayout(t.project).traces).toHaveLength(1);
    t.run({ type: 'part.remove', ids: [t.ids[0]] });
    expect(boardLayout(t.project).placements[t.ids[0]]).toBeUndefined();
    expect(boardLayout(t.project).traces).toEqual([]);
    expect(t.project.nets[0].nodes).toHaveLength(3);
  });

  it('never places a foreign member or draws copper for a wholly foreign net', () => {
    const t = twoBoards();
    t.run({ type: 'net.connect', name: 'LOCAL_2', pins: t.ids.slice(2).map((partId) => ({ partId, pinId: 'A' })) });
    const before = JSON.stringify(t.project);
    expect(() => t.run({ type: 'pcb.place', partId: t.ids[2], x: 12, y: 12 })).toThrow('belongs to');
    expect(() => t.run({ type: 'pcb.trace.add', net: 'LOCAL_2', points: [[10, 10], [20, 20]] })).toThrow('no placed pin');
    expect(JSON.stringify(t.project)).toBe(before);
    expect(() => t.run({ type: 'board.remove', id: 'PCB1' })).toThrow('cannot be removed');
    t.run({ type: 'board.remove', id: t.second });
    expect(t.project.parts).toHaveLength(4);
    expect(t.project.nets).toHaveLength(1);
    expect(partsForBoard(t.project, null).map((part) => part.id)).toEqual(t.ids.slice(2));
  });

  it('disconnects a pin without invalidating copper on the other board', () => {
    const t = twoBoards();
    t.run({ type: 'net.connect', name: 'BUS', pins: t.ids.map((partId) => ({ partId, pinId: 'A' })) });
    for (const boardId of ['PCB1', t.second]) t.run({ type: 'pcb.trace.add', boardId, net: 'BUS', points: [[10, 15], [35, 15]] });
    t.run({ type: 'net.disconnect', pins: [{ partId: t.ids[2], pinId: 'A' }] });
    expect(t.project.nets[0].nodes).toHaveLength(3);
    expect(boardLayout(t.project).traces).toHaveLength(1);
    expect(boardLayout(t.project, t.second).traces).toEqual([]);
    t.run({ type: 'pcb.unplace', partId: t.ids[3] });
    expect(boardLayout(t.project).traces).toHaveLength(1);
    expect(boardLayout(t.project, t.second).placements[t.ids[3]]).toBeDefined();
  });

  it('arranges only the requested sheet and preserves the legacy all-symbol command', () => {
    const t = twoBoards();
    const loose = String(t.run({ type: 'part.add', moduleId: 'test.header', position: [0, 0, 0] }).id);
    for (const id of [...t.ids, loose]) t.run({ type: 'part.update', id, patch: { schematic: { x: 999, y: 999 } } });
    t.run({ type: 'schematic.arrange', boardId: t.second });
    for (const part of t.project.parts) expect(part.schematic).toEqual(t.ids.slice(2).includes(part.id) ? expect.not.objectContaining({ x: 999, y: 999 }) : { x: 999, y: 999 });
    t.run({ type: 'schematic.arrange', boardId: null });
    expect(t.project.parts.find((part) => part.id === loose)!.schematic).not.toEqual({ x: 999, y: 999 });
    expect(t.project.parts[0].schematic).toEqual({ x: 999, y: 999 });
    t.run({ type: 'schematic.arrange' });
    expect(t.project.parts.every((part) => part.schematic?.x !== 999)).toBe(true);
  });

  it('validates all assignment members before changing any board or copper', () => {
    const t = twoBoards();
    const before = JSON.stringify(t.project);
    expect(() => t.run({ type: 'board.assign', boardId: t.second, partIds: [t.ids[0], 'missing'] })).toThrow('does not exist');
    expect(JSON.stringify(t.project)).toBe(before);
  });

  it('preserves an unaffected local route when deleting parts from several boards together', () => {
    const t = twoBoards();
    t.run({ type: 'net.connect', name: 'LOCAL_WITH_REMOTE', pins: [
      { partId: t.ids[1], pinId: 'A' }, { partId: t.ids[1], pinId: 'B' }, { partId: t.ids[2], pinId: 'A' },
    ] });
    t.run({ type: 'pcb.trace.add', net: 'LOCAL_WITH_REMOTE', points: [[35, 15], [35, 17.54]] });
    t.run({ type: 'part.remove', ids: [t.ids[0], t.ids[2]] });
    expect(t.project.nets[0].nodes).toHaveLength(2);
    expect(boardLayout(t.project).traces).toHaveLength(1);
  });

  it('rejects malformed additional layouts and resolves duplicate membership on reopen', () => {
    const t = twoBoards();
    const raw = () => JSON.parse(JSON.stringify(t.project)) as Project;
    const malformed = raw();
    malformed.boards![1].pcb!.traces = [null as never];
    expect(() => normalizeProject(malformed)).toThrow('invalid PCB layout');
    const invalidPlacement = raw();
    invalidPlacement.boards![1].pcb!.placements[t.ids[2]].x = NaN;
    expect(() => normalizeProject(invalidPlacement)).toThrow('invalid PCB layout');
    const duplicate = raw();
    duplicate.pcb.placements[t.ids[2]] = { x: 99, y: 99, rotation: 0, side: 'top' };
    duplicate.boards![0].pcb = { ...duplicate.pcb, width: 999 };
    const reopened = normalizeProject(duplicate);
    expect(boardLayout(reopened).width).toBe(100);
    expect(boardLayout(reopened).placements[t.ids[2]]).toBeUndefined();
    expect(boardLayout(reopened, t.second).placements[t.ids[2]]).toBeDefined();
    expect(projectBoards(reopened)[0].pcb).toBeUndefined();
  });

  it('rejects the reserved unassigned view sentinel as a physical board ID on import', () => {
    const t = twoBoards();
    const raw = JSON.parse(JSON.stringify(t.project)) as Project;
    raw.boards![1].id = 'unassigned';
    for (const part of raw.parts) if (part.boardId === t.second) part.boardId = 'unassigned';
    expect(() => normalizeProject(raw)).toThrow('reserved for off-board parts');
  });

  it('round-trips independent layouts and supports undo/redo through the ordinary store', () => {
    const t = twoBoards();
    const reopened = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(projectBoards(reopened)).toHaveLength(2);
    expect(boardLayout(reopened, t.second)).toEqual(boardLayout(t.project, t.second));
    expect(projectBoards(reopened)[0].pcb).toBeUndefined();
    const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-boards-')));
    store.project = reopened;
    const lookup = makeLookup(store.project, store.libraryLookup);
    expect(pcbPads(store.project, lookup, t.second)).toHaveLength(4);
    store.dispatch({ type: 'board.assign', partIds: [t.ids[2]], boardId: null }, 'test');
    expect(boardOfPart(store.project, t.ids[2])).toBeNull();
    store.undo('test');
    expect(boardOfPart(store.project, t.ids[2])).toBe(t.second);
    expect(boardLayout(store.project, t.second).placements[t.ids[2]]).toBeDefined();
    store.redo('test');
    expect(boardOfPart(store.project, t.ids[2])).toBeNull();
    store.flush();
  });
});
