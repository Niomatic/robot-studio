import { describe, expect, it } from 'vitest';
import { PASSIVES } from '@core/catalog/passives';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance } from '@core/types';
import { editedLabel, listPage, listTarget, nameList } from './schematicListModel';

function fixture() {
  const defs = new Map<string, ModuleDef>();
  for (const role of ['component', 'module', 'actuator', 'battery'] as const) defs.set(role, { ...PASSIVES[0], id: role, name: `A ${role}`, electricalRole: role });
  const part = (id: string, moduleId: string, extra: Partial<PartInstance> = {}): PartInstance => ({ id, name: `${id} name`, moduleId, position: [0, 0, 0], rotation: [0, 0, 0], ...extra });
  const project = {
    ...createProject('Listed'),
    assemblies: [{ id: 'A1', name: 'Front leg' }, { id: 'A2', name: 'Rear leg' }],
    boards: [{ id: 'PCB1', name: 'Carrier', sheets: [{ id: 'SCH1', name: 'Control', editedAt: '2026-11-14T10:00:00.000Z' }, { id: 'SCH2', name: 'Power', description: 'The regulator' }] }],
    parts: [
      part('R1', 'component', { boardId: 'PCB1' }), part('R2', 'component', { boardId: 'PCB1', schematicSheetId: 'SCH2' }),
      part('M1', 'actuator', { assemblyId: 'A1', schematicEditedAt: '2026-11-13T08:00:00.000Z' }), part('M2', 'actuator', { assemblyId: 'A2' }), part('M3', 'actuator', { assemblyId: 'A1' }),
    ],
  };
  project.nets = [{ id: 'N1', name: 'BUS', nodes: [{ partId: 'R1', pinId: '1' }, { partId: 'R2', pinId: '1' }, { partId: 'M1', pinId: '1' }] }];
  return { project, lookup: (id: string) => defs.get(id) };
}

describe('the list pages of the Schematic place', () => {
  it('knows which list a navigation state asks for', () => {
    const { project } = fixture();
    expect(listTarget(project, 'boards', 'PCB1', 'board')).toEqual({ kind: 'sheets', boardId: 'PCB1' });
    expect(listTarget(project, 'boards', 'PCB1', 'group')).toEqual({ kind: 'boards' });
    expect(listTarget(project, 'actuators', null, 'group')).toEqual({ kind: 'devices', section: 'actuators' });
    expect(listTarget(project, 'boards', 'PCB9', 'board')).toBeNull();
    expect(listTarget(project, 'boards', 'PCB1', null)).toBeNull();
  });

  it('lists a board\'s sheets with what each holds, its date, and where a click leads', () => {
    const { project, lookup } = fixture();
    const page = listPage(project, lookup, { kind: 'sheets', boardId: 'PCB1' });
    expect(page.title).toBe('Carrier');
    expect(page.editedAt).toBe('2026-11-14T10:00:00.000Z');
    const [control, power] = page.sections[0].rows;
    expect(control).toMatchObject({ tag: 'SCH1', title: 'Control', abstract: 'R1 R1 name', editedAt: '2026-11-14T10:00:00.000Z', open: { section: 'boards', boardId: 'PCB1', sheetId: 'SCH1' } });
    expect(control.facts).toEqual(['1 component', '1 net', '1 to other sheets']);
    // A description says what a page holds better than its part names; no date is none recorded.
    expect(power).toMatchObject({ abstract: 'The regulator', editedAt: null });
  });

  it('lists the boards, each leading to its own sheets', () => {
    const { project, lookup } = fixture();
    const [board] = listPage(project, lookup, { kind: 'boards' }).sections[0].rows;
    expect(board).toMatchObject({ title: 'Carrier', abstract: 'Control · Power', editedAt: '2026-11-14T10:00:00.000Z', open: { section: 'boards', boardId: 'PCB1', list: 'board' } });
    expect(board.facts).toContain('2 sheets');
  });

  it('lists the devices of a group by where they sit in the robot', () => {
    const { project, lookup } = fixture();
    const page = listPage(project, lookup, { kind: 'devices', section: 'actuators' });
    expect(page.sections.map((section) => [section.title, section.rows.map((row) => row.tag)])).toEqual([['Front leg', ['M1', 'M3']], ['Rear leg', ['M2']]]);
    expect(page.sections[0].rows[0]).toMatchObject({ abstract: 'A actuator', editedAt: '2026-11-13T08:00:00.000Z', open: { section: 'actuators', partId: 'M1' } });
    expect(page.sections[0].rows[0].facts).toEqual([expect.stringMatching(/pins?$/), '1 connected', 'to R1 · R2']);
    expect(listPage(project, lookup, { kind: 'devices', section: 'batteries' }).sections).toEqual([]);
  });

  it('says when, in words a person reads, and says so when nothing was recorded', () => {
    const now = new Date(2026, 10, 14, 23, 0);
    expect(editedLabel(new Date(2026, 10, 14, 22, 41).toISOString(), now).text).toBe('Today, 22:41');
    expect(editedLabel(new Date(2026, 10, 13, 9, 5).toISOString(), now).text).toBe('Yesterday, 09:05');
    expect(editedLabel(new Date(2026, 2, 3, 14, 3).toISOString(), now).text).toBe('3 Mar, 14:03');
    expect(editedLabel(new Date(2025, 2, 3, 14, 3).toISOString(), now).text).toBe('3 Mar 2025');
    expect(editedLabel(null, now).text).toBe('Not recorded');
    expect(nameList(['a', 'b', 'c', 'd', 'e', 'f'])).toBe('a · b · c · d · +2 more');
  });
});
