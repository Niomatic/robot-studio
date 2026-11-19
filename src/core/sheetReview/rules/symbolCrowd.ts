import { SCH } from '../../schematic';
import type { SheetIssue, SheetRule } from '../types';
import { bodies, gap, middle, overlaps } from '../geometry';

/** Two symbols closer than a grid step: their pins' names and wires have no room between them. */
export const symbolCrowd: SheetRule = {
  id: 'symbol.crowded',
  title: 'Symbols too close',
  what: `Two symbols whose boxes stand closer than one grid step (${SCH.grid}) without overlapping.`,
  check({ symbols }) {
    const issues: SheetIssue[] = [];
    for (let i = 0; i < symbols.length; i++) for (let j = i + 1; j < symbols.length; j++) {
      const a = symbols[i], b = symbols[j];
      const pairs = bodies(a).flatMap((one) => bodies(b).map((other) => ({ one, other })));
      if (pairs.some(({ one, other }) => overlaps(one, other))) continue;
      const near = pairs.find(({ one, other }) => gap(one, other) < SCH.grid);
      if (!near) continue;
      const [ax, ay] = middle(near.one), [bx, by] = middle(near.other);
      issues.push({ rule: this.id, severity: 'warning', message: `${a.part.id} and ${b.part.id} stand closer than a grid step: no room for their pins' names and wires.`, at: [(ax + bx) / 2, (ay + by) / 2], parts: [a.part.id, b.part.id] });
    }
    return issues;
  },
};
