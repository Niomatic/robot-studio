import { SCH } from '../../schematic';
import type { SheetIssue, SheetRule } from '../types';
import { runLength } from '../geometry';

/** A run much longer than the way between its pins: it wanders round the sheet, usually because something is in the way. */
export const wireDetour: SheetRule = {
  id: 'wire.detour',
  title: 'A wire that detours',
  what: `A run more than twice as long as the way between its two pins, and longer by at least ${20 * SCH.grid}.`,
  check({ nets }) {
    const issues: SheetIssue[] = [];
    for (const view of nets) for (const link of view.links) {
      const straight = Math.abs(link.to.x - link.from.x) + Math.abs(link.to.y - link.from.y), length = runLength(link);
      if (length <= 2 * straight || length - straight < 20 * SCH.grid) continue;
      const half = link.points[Math.floor(link.points.length / 2)];
      issues.push({
        rule: this.id, severity: 'warning',
        message: `${view.net.name} from ${link.from.ref.partId}.${link.from.ref.pinId} to ${link.to.ref.partId}.${link.to.ref.pinId} runs ${Math.round(length)} for ${Math.round(straight)} between them: move them closer, or out of each other's way.`,
        at: [half.x, half.y], parts: [...new Set([link.from.ref.partId, link.to.ref.partId])], nets: [view.net.name],
      });
    }
    return issues;
  },
};
