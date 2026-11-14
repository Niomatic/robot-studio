import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { createProject } from './project';
import { schematicNavigation } from './schematicView';

it('keeps legacy navigation working and selects a stable first page for new board navigation', () => {
  const project = createProject();
  expect(schematicNavigation(project, {}, { boardId: 'unassigned' }).schematicSection).toBe('modules');
  expect(schematicNavigation(project, {}, { boardId: 'PCB1' })).toMatchObject({ boardId: 'PCB1', schematicSection: 'boards', schematicSheetId: 'SCH1' });
  expect(schematicNavigation(project, {}, { schematicSection: 'boards' }).boardId).toBe('PCB1');
  expect(schematicNavigation(project, { boardId: 'PCB1', schematicSection: 'boards' }, { boardId: null }).schematicSection).toBe('overview');
});

it('recovers after sheet/board deletion and clears a device assembly filter when changing sections', () => {
  let project = createProject();
  project = applyCommand(project, { type: 'board.create', name: 'Vision' }, () => undefined).project;
  project = applyCommand(project, { type: 'schematic.sheet.create', boardId: 'PCB2', name: 'Camera' }, () => undefined).project;
  const current = schematicNavigation(project, {}, { boardId: 'PCB2', schematicSheetId: 'SCH2' });
  project = applyCommand(project, { type: 'schematic.sheet.remove', boardId: 'PCB2', id: 'SCH2' }, () => undefined).project;
  expect(schematicNavigation(project, current).schematicSheetId).toBe('SCH1');
  project = applyCommand(project, { type: 'board.remove', id: 'PCB2' }, () => undefined).project;
  expect(schematicNavigation(project, current)).toMatchObject({ boardId: null, schematicSection: 'overview', schematicSheetId: null });
  project.assemblies.push({ id: 'A1', name: 'Leg' });
  expect(schematicNavigation(project, { schematicSection: 'actuators', schematicAssemblyId: 'A1' }, { schematicSection: 'batteries' }).schematicAssemblyId).toBeNull();
});

it('keeps all actuators on one canvas even for legacy assembly navigation', () => {
  const project = createProject();
  project.assemblies.push({ id: 'A1', name: 'Leg' });
  expect(schematicNavigation(project, {}, { schematicSection: 'actuators', schematicAssemblyId: 'A1' })).toMatchObject({ schematicSection: 'actuators', schematicAssemblyId: null });
  expect(schematicNavigation(project, { schematicSection: 'actuators', schematicAssemblyId: 'A1' }).schematicAssemblyId).toBeNull();
});

it('opens a list page in place of a drawing, and leaves it when the navigator goes elsewhere', () => {
  const project = createProject();
  const boardList = schematicNavigation(project, {}, { schematicSection: 'boards', boardId: 'PCB1', schematicList: 'board' });
  expect(boardList).toMatchObject({ schematicSection: 'boards', boardId: 'PCB1', schematicList: 'board' });
  // A project broadcast or a workspace switch keeps it.
  expect(schematicNavigation(project, boardList).schematicList).toBe('board');
  expect(schematicNavigation(project, boardList, { workspace: 'schematic' }).schematicList).toBe('board');
  // Opening a sheet leaves the list.
  expect(schematicNavigation(project, boardList, { schematicSection: 'boards', boardId: 'PCB1', schematicSheetId: 'SCH1' }).schematicList).toBeNull();
  expect(schematicNavigation(project, {}, { schematicSection: 'actuators', schematicList: 'group' }).schematicList).toBe('group');
  // A list only where it lists something: no board's sheets outside Control boards, nothing on the overview.
  expect(schematicNavigation(project, {}, { schematicSection: 'actuators', schematicList: 'board' }).schematicList).toBeNull();
  expect(schematicNavigation(project, {}, { schematicSection: 'overview', schematicList: 'group' }).schematicList).toBeNull();
  expect(schematicNavigation(project, {}, { schematicSection: 'boards', schematicList: 'nonsense' as never }).schematicList).toBeNull();
});
