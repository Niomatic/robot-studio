import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProjectStore } from '../server/store';
import { boardCircuit } from './boardCircuit';
import { boardLayout, boardOfPart, projectForBoard } from './boards';
import { PASSIVES } from './catalog/passives';
import { applyCommand, type Command } from './commands';
import { createProject, normalizeProject } from './project';
import { boardSheets, partsForSchematicSheet, projectForSchematicSheet, schematicSheetById, schematicSheetOfPart } from './schematicSheets';

function fixture() {
  let project = createProject('One PCB, several drawings');
  const lookup = (id: string) => PASSIVES.find((module) => module.id === id);
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const ids = [10, 30, 50].map((x) => {
    const id = String(run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1', position: [0, 0, 0] }).id);
    run({ type: 'pcb.place', partId: id, x, y: 15 });
    return id;
  });
  run({ type: 'net.connect', name: 'SHARED_SIGNAL', pins: ids.map((partId) => ({ partId, pinId: '1' })) });
  run({ type: 'pcb.trace.add', net: 'SHARED_SIGNAL', points: [[10, 15], [50, 15]] });
  run({ type: 'pcb.via.add', net: 'SHARED_SIGNAL', at: [30, 15] });
  return { run, ids, lookup, get project() { return project; } };
}

describe('several schematic sheets of one physical board', () => {
  it('projects an old board into its implicit first sheet without changing physical state', () => {
    const t = fixture();
    const raw = structuredClone(t.project);
    delete raw.boards;
    for (const part of raw.parts) { delete part.boardId; delete part.schematicSheetId; }
    const reopened = normalizeProject(raw);
    expect(boardSheets(reopened)).toEqual([{ id: 'SCH1', name: 'Main schematic' }]);
    expect(partsForSchematicSheet(reopened, 'PCB1').map((part) => part.id)).toEqual(t.ids);
    expect(schematicSheetOfPart(reopened, t.ids[0])).toEqual({ boardId: 'PCB1', sheetId: 'SCH1' });
    expect(reopened.pcb).toEqual(raw.pcb);
    expect(reopened.nets).toEqual(raw.nets);
    expect(reopened.parts.map((part) => part.schematic)).toEqual(raw.parts.map((part) => part.schematic));
    expect(reopened.boards).toBeUndefined();
  });

  it('moves drawing membership while keeping copper, wiring and 3D poses unchanged', () => {
    const t = fixture();
    const before = structuredClone(t.project);
    const sheetId = String(t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power supply' }).id);
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId, partIds: [t.ids[1]] });
    expect(t.project.pcb).toEqual(before.pcb);
    expect(t.project.nets).toEqual(before.nets);
    expect(t.project.parts.map((part) => [part.position, part.rotation, part.schematic])).toEqual(before.parts.map((part) => [part.position, part.rotation, part.schematic]));
    expect(boardOfPart(t.project, t.ids[1])).toBe('PCB1');
    expect(partsForSchematicSheet(t.project, 'PCB1', sheetId).map((part) => part.id)).toEqual([t.ids[1]]);
    const page = projectForSchematicSheet(t.project, 'PCB1', sheetId);
    expect(page.nets[0].nodes).toEqual([{ partId: t.ids[1], pinId: '1' }]);
    expect(page.pcb).toBe(t.project.pcb);
    expect(projectForBoard(t.project).parts).toHaveLength(3);
    expect(boardCircuit(projectForBoard(t.project), t.lookup)).toEqual(boardCircuit(before, t.lookup));
  });

  it('renames sheets without changing stable identities and rehomes removed pages predictably', () => {
    const t = fixture();
    const sheetId = String(t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Temporary' }).id);
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId, partIds: [t.ids[1]] });
    t.run({ type: 'schematic.sheet.update', boardId: 'PCB1', id: sheetId, patch: { name: 'Motor signals', description: 'Driver outputs' } });
    expect(schematicSheetById(t.project, 'PCB1', sheetId)).toEqual({ id: sheetId, name: 'Motor signals', description: 'Driver outputs', editedAt: expect.any(String) });
    const physical = JSON.stringify({ pcb: t.project.pcb, nets: t.project.nets });
    expect(() => t.run({ type: 'schematic.sheet.remove', boardId: 'PCB1', id: 'SCH1' })).toThrow('first schematic sheet');
    t.run({ type: 'schematic.sheet.remove', boardId: 'PCB1', id: sheetId });
    expect(schematicSheetOfPart(t.project, t.ids[1])).toEqual({ boardId: 'PCB1', sheetId: 'SCH1' });
    expect(t.project.parts[1].schematicSheetId).toBeUndefined();
    expect(JSON.stringify({ pcb: t.project.pcb, nets: t.project.nets })).toBe(physical);
  });

  it('keeps page IDs scoped to their board and rejects cross-board drawing moves atomically', () => {
    const t = fixture();
    const boardId = String(t.run({ type: 'board.create', name: 'Second controller' }).id);
    for (const id of ['PCB1', boardId]) t.run({ type: 'schematic.sheet.create', boardId: id, name: id === 'PCB1' ? 'Power' : 'Sensors' });
    expect(schematicSheetById(t.project, 'PCB1', 'SCH2').name).toBe('Power');
    expect(schematicSheetById(t.project, boardId, 'SCH2').name).toBe('Sensors');
    const before = JSON.stringify(t.project);
    expect(() => t.run({ type: 'schematic.sheet.assign', boardId, sheetId: 'SCH2', partIds: [t.ids[0]] })).toThrow('does not belong');
    expect(() => t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[0], 'missing'] })).toThrow('does not exist');
    expect(JSON.stringify(t.project)).toBe(before);
  });

  it('validates an atomic physical-board/page move before clearing any old copper', () => {
    const t = fixture();
    const boardId = String(t.run({ type: 'board.create', name: 'Second controller' }).id);
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[0]] });
    const before = JSON.stringify(t.project);
    expect(() => t.run({ type: 'board.assign', boardId, schematicSheetId: 'SCH2', partIds: [t.ids[0]] })).toThrow('does not exist');
    expect(JSON.stringify(t.project)).toBe(before);
    t.run({ type: 'board.assign', boardId: 'PCB1', schematicSheetId: 'SCH1', partIds: [t.ids[0]] });
    expect(t.project.pcb.traces).toHaveLength(1);
    t.run({ type: 'board.assign', boardId, schematicSheetId: 'SCH1', partIds: [t.ids[0]] });
    expect(schematicSheetOfPart(t.project, t.ids[0])).toEqual({ boardId, sheetId: 'SCH1' });
    expect(t.project.pcb.placements[t.ids[0]]).toBeUndefined();
    expect(t.project.nets[0].nodes).toHaveLength(3);
    t.run({ type: 'board.remove', id: boardId });
    expect(t.project.parts[0].schematicSheetId).toBeUndefined();
  });

  it('drops stale sheet references after a board move and an explicit unassignment', () => {
    const t = fixture();
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[0]] });
    const boardId = String(t.run({ type: 'board.create', name: 'Second controller' }).id);
    t.run({ type: 'board.assign', boardId, partIds: [t.ids[0]] });
    expect(t.project.parts[0].schematicSheetId).toBeUndefined();
    expect(schematicSheetOfPart(t.project, t.ids[0])).toEqual({ boardId, sheetId: 'SCH1' });
    t.run({ type: 'board.assign', boardId: null, partIds: [t.ids[0]] });
    expect(schematicSheetOfPart(t.project, t.ids[0])).toBeNull();
  });

  it('tidies only the requested page, leaving all other drawing positions untouched', () => {
    const t = fixture();
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[1]] });
    for (const id of t.ids) t.run({ type: 'part.update', id, patch: { schematic: { x: 999, y: 999 } } });
    t.run({ type: 'schematic.arrange', boardId: 'PCB1', sheetId: 'SCH2' });
    expect(t.project.parts[1].schematic).not.toEqual({ x: 999, y: 999 });
    expect(t.project.parts[0].schematic).toEqual({ x: 999, y: 999 });
    expect(t.project.parts[2].schematic).toEqual({ x: 999, y: 999 });
  });

  it('adds and duplicates a part directly on its target drawing page', () => {
    const t = fixture();
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    const before = JSON.stringify(t.project);
    expect(() => t.run({ type: 'part.add', moduleId: PASSIVES[0].id, schematicSheetId: 'SCH2' })).toThrow('requires a physical boardId');
    expect(() => t.run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1', schematicSheetId: 'missing' })).toThrow('does not exist');
    expect(JSON.stringify(t.project)).toBe(before);
    const id = String(t.run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1', schematicSheetId: 'SCH2', position: [0, 0, 0] }).id);
    const copy = String(t.run({ type: 'part.duplicate', id }).id);
    expect(schematicSheetOfPart(t.project, id)).toEqual({ boardId: 'PCB1', sheetId: 'SCH2' });
    expect(schematicSheetOfPart(t.project, copy)).toEqual({ boardId: 'PCB1', sheetId: 'SCH2' });
    expect(t.project.parts.find((part) => part.id === id)!.schematic).not.toEqual(t.project.parts.find((part) => part.id === copy)!.schematic);
    expect(t.project.pcb.placements[id]).toBeUndefined();
    expect(t.project.pcb.placements[copy]).toBeUndefined();
  });

  it('duplicates a legacy board-mounted assembly onto the same page without occupying slots from another page', () => {
    const t = fixture();
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[0]] });
    const assembly = String(t.run({ type: 'assembly.create', name: 'Board-mounted circuit', partIds: [t.ids[0]] }).id);
    t.run({ type: 'part.update', id: t.ids[0], patch: { schematic: { x: 3000, y: 3000 } } });
    t.run({ type: 'part.update', id: t.ids[1], patch: { schematic: { x: 800, y: 40 } } });
    const legacy = structuredClone(t.project);
    delete legacy.parts[0].boardId;
    expect(boardOfPart(legacy, t.ids[0])).toBe('PCB1');
    const outcome = applyCommand(legacy, { type: 'assembly.duplicate', id: assembly }, t.lookup);
    const copyId = (outcome.result.parts as Record<string, string>)[t.ids[0]];
    const copy = outcome.project.parts.find((part) => part.id === copyId)!;
    expect(schematicSheetOfPart(outcome.project, copyId)).toEqual({ boardId: 'PCB1', sheetId: 'SCH2' });
    expect(copy.boardId).toBe('PCB1');
    expect(copy.schematic).toEqual({ x: 800, y: 40 });
    expect(copy.schematic).not.toEqual(legacy.parts[0].schematic);
    expect(outcome.project.pcb).toEqual(legacy.pcb);
    expect(outcome.project.nets).toEqual(legacy.nets);
    expect(outcome.project.pcb.placements[copyId]).toBeUndefined();
  });

  it('round-trips sheet metadata and membership while cleaning dangling page references', () => {
    const t = fixture();
    const boardId = String(t.run({ type: 'board.create', name: 'Second controller' }).id);
    t.run({ type: 'schematic.sheet.create', boardId, name: 'Sensors', description: 'I2C bus' });
    t.run({ type: 'board.assign', boardId, schematicSheetId: 'SCH2', partIds: [t.ids[1]] });
    const raw = structuredClone(t.project);
    raw.parts[0].schematicSheetId = 'missing';
    const reopened = normalizeProject(raw);
    expect(boardSheets(reopened, boardId)[1]).toEqual({ id: 'SCH2', name: 'Sensors', description: 'I2C bus', editedAt: boardSheets(t.project, boardId)[1].editedAt });
    expect(schematicSheetOfPart(reopened, t.ids[1])).toEqual({ boardId, sheetId: 'SCH2' });
    expect(reopened.parts[0].schematicSheetId).toBeUndefined();
    expect(boardLayout(reopened, boardId)).toEqual(boardLayout(t.project, boardId));
    const invalid = structuredClone(t.project);
    invalid.boards![1].sheets!.push({ id: 'SCH2', name: 'Duplicate' });
    expect(() => normalizeProject(invalid)).toThrow('repeated');
  });

  it('restores drawing membership through ordinary undo and redo without changing the PCB', () => {
    const t = fixture();
    t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
    const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-sheets-')));
    store.project = t.project;
    try {
      const pcb = JSON.stringify(store.project.pcb);
      store.dispatch({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.ids[1]] }, 'test');
      expect(schematicSheetOfPart(store.project, t.ids[1])?.sheetId).toBe('SCH2');
      store.undo('test');
      expect(schematicSheetOfPart(store.project, t.ids[1])?.sheetId).toBe('SCH1');
      store.redo('test');
      expect(schematicSheetOfPart(store.project, t.ids[1])?.sheetId).toBe('SCH2');
      expect(JSON.stringify(store.project.pcb)).toBe(pcb);
    } finally { store.flush(); }
  });
});
