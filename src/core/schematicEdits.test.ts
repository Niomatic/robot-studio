import { describe, expect, it } from 'vitest';
import { HARDWARE } from './catalog/hardware';
import { PASSIVES } from './catalog/passives';
import { applyCommand, type Command } from './commands';
import { createProject, normalizeProject } from './project';
import { clearSchematicEdits, latestEdit } from './schematicEdits';
import { boardSheets, schematicSheetById } from './schematicSheets';

function fixture() {
  let project = createProject('Dated sheets');
  const lookup = (id: string) => [...PASSIVES, ...HARDWARE].find((module) => module.id === id);
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const a = String(run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1' }).id);
  run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
  const b = String(run({ type: 'part.add', moduleId: PASSIVES[0].id, boardId: 'PCB1', schematicSheetId: 'SCH2' }).id);
  const mechanical = String(run({ type: 'part.add', moduleId: HARDWARE[0].id }).id);
  return { run, a, b, mechanical, get project() { return project; } };
}

/** Clears every date so the next command shows what it stamps. */
const undated = (t: ReturnType<typeof fixture>) => clearSchematicEdits(t.project);
const edited = (t: ReturnType<typeof fixture>, sheetId: string) => schematicSheetById(t.project, 'PCB1', sheetId).editedAt;

describe('when a schematic sheet or a part was last edited', () => {
  it('dates the sheet a command changed and leaves the others alone', () => {
    const t = fixture();
    undated(t);
    t.run({ type: 'part.update', id: t.b, patch: { name: 'Pull-up' } });
    expect(edited(t, 'SCH2')).toBeDefined();
    expect(edited(t, 'SCH1')).toBeUndefined();
    expect(t.project.parts.find((part) => part.id === t.b)!.schematicEditedAt).toBe(edited(t, 'SCH2'));
    expect(t.project.parts.find((part) => part.id === t.a)!.schematicEditedAt).toBeUndefined();
  });

  it('dates both ends of a new connection, both pages of a move, and a renamed page', () => {
    const t = fixture();
    undated(t);
    t.run({ type: 'net.connect', pins: [{ partId: t.a, pinId: '1' }, { partId: t.b, pinId: '1' }] });
    expect([edited(t, 'SCH1'), edited(t, 'SCH2')].every(Boolean)).toBe(true);
    undated(t);
    t.run({ type: 'schematic.sheet.assign', boardId: 'PCB1', sheetId: 'SCH2', partIds: [t.a] });
    expect([edited(t, 'SCH1'), edited(t, 'SCH2')].every(Boolean)).toBe(true);
    undated(t);
    t.run({ type: 'schematic.sheet.update', boardId: 'PCB1', id: 'SCH1', patch: { name: 'Control' } });
    expect(edited(t, 'SCH1')).toBeDefined();
    expect(edited(t, 'SCH2')).toBeUndefined();
  });

  it('dates nothing for a change the schematic does not show', () => {
    const t = fixture();
    undated(t);
    t.run({ type: 'part.update', id: t.a, patch: { position: [10, 0, 0] } });
    t.run({ type: 'part.update', id: t.mechanical, patch: { name: 'Bracket' } });
    expect(boardSheets(t.project, 'PCB1').map((sheet) => sheet.editedAt)).toEqual([undefined, undefined]);
    expect(t.project.parts.some((part) => part.schematicEditedAt)).toBe(false);
  });

  it('keeps the dates through a save, and drops a date that is not one', () => {
    const t = fixture();
    const raw = JSON.parse(JSON.stringify(t.project));
    raw.parts[0].schematicEditedAt = 'yesterday';
    raw.boards[0].sheets[1].editedAt = 42;
    const reopened = normalizeProject(raw);
    expect(reopened.parts[0].schematicEditedAt).toBeUndefined();
    expect(reopened.parts[1].schematicEditedAt).toBe(t.project.parts[1].schematicEditedAt);
    expect(boardSheets(reopened, 'PCB1')[0].editedAt).toBe(edited(t, 'SCH1'));
    expect(boardSheets(reopened, 'PCB1')[1].editedAt).toBeUndefined();
  });

  it('names the latest of several dates, or none', () => {
    expect(latestEdit([undefined, '2026-11-14T10:00:00.000Z', '2026-11-14T09:00:00.000Z'])).toBe('2026-11-14T10:00:00.000Z');
    expect(latestEdit([undefined])).toBeNull();
  });
});
