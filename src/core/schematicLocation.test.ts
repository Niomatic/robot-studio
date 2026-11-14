import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import { schematicPartLocation } from './schematicLocation';

it('follows endpoints to their actual page or dedicated device group', () => {
  let project = createProject();
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
  const run = (cmd: Command) => { const outcome = applyCommand(project, cmd, lookup); project = outcome.project; return String(outcome.result.id); };
  run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Power' });
  const part = run({ type: 'part.add', moduleId: 'power.regulator.lm2596-5v', boardId: 'PCB1', schematicSheetId: 'SCH2' });
  const motor = run({ type: 'part.add', moduleId: 'motor.servo.ds3218', boardId: 'PCB1' });
  const resistor = run({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000' });
  expect(schematicPartLocation(project, lookup, part)).toMatchObject({ section: 'boards', boardId: 'PCB1', sheetId: 'SCH2' });
  expect(schematicPartLocation(project, lookup, motor)).toMatchObject({ section: 'actuators' });
  expect(schematicPartLocation(project, lookup, resistor)).toBeNull();
  expect(schematicPartLocation(project, lookup, 'missing')).toBeNull();
});
