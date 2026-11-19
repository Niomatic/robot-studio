import type { SheetIssue, SheetRule } from '../types';
import { bodies, middle, overlaps } from '../geometry';

/** Two symbols drawn over each other: nothing on the sheet can be read there. */
export const symbolOverlap: SheetRule = {
  id: 'symbol.overlap',
  title: 'Symbols over each other',
  what: 'Two symbols whose boxes overlap.',
  check({ symbols }) {
    const issues: SheetIssue[] = [];
    for (let i = 0; i < symbols.length; i++) for (let j = i + 1; j < symbols.length; j++) {
      const a = symbols[i], b = symbols[j];
      const hit = bodies(a).flatMap((one) => bodies(b).filter((other) => overlaps(one, other)).map((other) => ({ one, other })))[0];
      if (!hit) continue;
      const box = { x0: Math.max(hit.one.x0, hit.other.x0), y0: Math.max(hit.one.y0, hit.other.y0), x1: Math.min(hit.one.x1, hit.other.x1), y1: Math.min(hit.one.y1, hit.other.y1) };
      issues.push({ rule: this.id, severity: 'error', message: `${a.part.id} and ${b.part.id} are drawn over each other.`, at: middle(box), parts: [a.part.id, b.part.id] });
    }
    return issues;
  },
};
