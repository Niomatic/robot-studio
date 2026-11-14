import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand, type Command } from '@core/commands';
import { createProject } from '@core/project';
import { projectForSchematicScope, scopeKey } from './schematicScope';

it('keeps device groups separate from board drawings without changing PCB ownership or global wiring', () => {
  let project = createProject();
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
  const run = (cmd: Command) => { const result = applyCommand(project, cmd, lookup); project = result.project; return String(result.result.id); };
  const motor = run({ type: 'part.add', moduleId: 'motor.servo.ds3218', boardId: 'PCB1' });
  const battery = run({ type: 'part.add', moduleId: BUILTIN_CATALOG.find((def) => def.specs.capacity_mAh)!.id, boardId: 'PCB1' });
  const module = run({ type: 'part.add', moduleId: 'power.regulator.lm2596-5v', boardId: 'PCB1' });
  run({ type: 'net.connect', pins: [{ partId: motor, pinId: 'GND' }, { partId: module, pinId: 'OUT-' }] });
  const before = structuredClone(project);
  expect(projectForSchematicScope(project, lookup, { kind: 'board', boardId: 'PCB1', sheetId: 'SCH1' }).parts.map((p) => p.id)).toEqual([module]);
  expect(projectForSchematicScope(project, lookup, { kind: 'actuators' }).parts.map((p) => p.id)).toEqual([motor]);
  expect(projectForSchematicScope(project, lookup, { kind: 'batteries' }).parts.map((p) => p.id)).toEqual([battery]);
  expect(projectForSchematicScope(project, lookup, { kind: 'modules' }).parts.map((p) => p.id)).toEqual([module]);
  expect(project).toEqual(before);
});

it('packs a three-actuator group into two readable columns instead of a tall schematic column', () => {
  let project = createProject();
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
  for (let index = 0; index < 3; index++) project = applyCommand(project, { type: 'part.add', moduleId: 'motor.servo.ds3218' }, lookup).project;
  const devices = projectForSchematicScope(project, lookup, { kind: 'actuators' }).parts;
  expect(devices[0].schematic!.y).toBe(devices[1].schematic!.y);
  expect(devices[1].schematic!.x).toBeGreaterThan(devices[0].schematic!.x);
  expect(devices[2].schematic!.y - devices[0].schematic!.y).toBeLessThan(300);
});

it('keeps motors from different mechanical assemblies on the same unchanged drawing projection', () => {
  let project = createProject();
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
  project.assemblies = [{ id: 'A1', name: 'Left leg' }, { id: 'A2', name: 'Right leg' }];
  for (const assemblyId of ['A1', 'A2']) project = applyCommand(project, { type: 'part.add', moduleId: 'motor.servo.ds3218', assemblyId }, lookup).project;
  const before = structuredClone(project);
  const all = projectForSchematicScope(project, lookup, { kind: 'actuators' });
  expect(projectForSchematicScope(project, lookup, { kind: 'actuators', assemblyId: 'A1' }).parts).toEqual(all.parts);
  expect(scopeKey({ kind: 'actuators', assemblyId: 'A1' })).toBe(scopeKey({ kind: 'actuators' }));
  expect(all.parts).toHaveLength(2);
  expect(project).toEqual(before);
});

it('derives nonoverlapping module inventory positions across pages and handles a removed page safely', () => {
  let project = createProject();
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
  const run = (cmd: Command) => { const result = applyCommand(project, cmd, lookup); project = result.project; return String(result.result.id); };
  run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
  for (const schematicSheetId of ['SCH1', 'SCH2']) {
    const id = run({ type: 'part.add', moduleId: 'power.regulator.lm2596-5v', boardId: 'PCB1', schematicSheetId });
    run({ type: 'part.update', id, patch: { schematic: { x: 80, y: 40 } } });
  }
  const before = structuredClone(project);
  const inventory = projectForSchematicScope(project, lookup, { kind: 'modules' });
  expect(inventory.parts[0].schematic).not.toEqual(inventory.parts[1].schematic);
  expect(project).toEqual(before);
  run({ type: 'schematic.sheet.remove', boardId: 'PCB1', id: 'SCH2' });
  expect(projectForSchematicScope(project, lookup, { kind: 'board', boardId: 'PCB1', sheetId: 'SCH2' }).parts).toEqual([]);
});
