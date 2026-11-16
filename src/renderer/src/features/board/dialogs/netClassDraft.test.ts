import { expect, it } from 'vitest';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { createProject } from '@core/project';
import type { PcbNetClasses } from '@core/pcbNetClasses';
import { addNetClass, assignNetClass, removeNetClass } from './netClassDraft';

const rules = pcbConfiguration(createProject('Classes').pcb).rules;
const source = (): PcbNetClasses => ({ classes: [{ id: 'NC1', name: 'Power', minWidth: .5, trackWidth: .6, maxWidth: 1.2, clearance: .25 }, { id: 'CTRL', name: 'Class 2', minWidth: .2, trackWidth: .25, maxWidth: .5, clearance: .2 }], assignments: [{ netId: 'P', classId: 'NC1' }, { netId: 'C', classId: 'CTRL' }] });

it('adds a safe distinct ID and name, inheriting the draft board defaults without changing saved data', () => {
  const value = source(), before = structuredClone(value), added = addNetClass(value, rules);
  expect(added.id).toBe('NC3');
  expect(added.value.classes.at(-1)).toMatchObject({ id: 'NC3', name: 'Class 3', minWidth: rules.signalWidth, trackWidth: rules.signalWidth, clearance: rules.clearance });
  expect(added.value.assignments).toEqual(before.assignments); expect(value).toEqual(before);
  expect(addNetClass(null, rules).value.classes).toHaveLength(1);
});

it('reassigns only the chosen net and returns it explicitly to defaults without duplicate memberships', () => {
  const value = source(), before = structuredClone(value), assigned = assignNetClass(value, 'P', 'CTRL');
  expect(assigned.assignments).toEqual([{ netId: 'C', classId: 'CTRL' }, { netId: 'P', classId: 'CTRL' }]);
  expect(assignNetClass(assigned, 'P', '').assignments).toEqual([{ netId: 'C', classId: 'CTRL' }]);
  expect(() => assignNetClass(value, 'P', 'missing')).toThrow(/existing/); expect(value).toEqual(before);
});

it('deletes only the selected class and its memberships, with null removing the last class', () => {
  const value = source(), remaining = removeNetClass(value, 'NC1')!;
  expect(remaining.classes.map((item) => item.id)).toEqual(['CTRL']); expect(remaining.assignments).toEqual([{ netId: 'C', classId: 'CTRL' }]);
  expect(removeNetClass(remaining, 'CTRL')).toBeNull(); expect(value.classes).toHaveLength(2); expect(value.assignments).toHaveLength(2);
});
