import type { PcbNetClasses } from '@core/pcbNetClasses';
import type { PcbRuleOverrides } from '@core/pcbConfiguration';

export function addNetClass(value: PcbNetClasses | null, rules: PcbRuleOverrides): { value: PcbNetClasses; id: string } {
  const current = value ?? { classes: [], assignments: [] };
  let index = 1;
  while (current.classes.some((item) => item.id === `NC${index}` || item.name.toLocaleLowerCase('en-US') === `class ${index}`)) index++;
  const id = `NC${index}`;
  return { id, value: { ...current, classes: [...current.classes, { id, name: `Class ${index}`, trackWidth: rules.signalWidth, minWidth: rules.signalWidth, maxWidth: 10, clearance: rules.clearance }] } };
}

export function removeNetClass(value: PcbNetClasses, id: string): PcbNetClasses | null {
  const classes = value.classes.filter((item) => item.id !== id);
  return classes.length ? { classes, assignments: value.assignments.filter((item) => item.classId !== id) } : null;
}

export function assignNetClass(value: PcbNetClasses, netId: string, classId: string): PcbNetClasses {
  if (classId && !value.classes.some((item) => item.id === classId)) throw new Error('Choose an existing net class.');
  return { ...value, assignments: [...value.assignments.filter((item) => item.netId !== netId), ...(classId ? [{ netId, classId }] : [])] };
}
