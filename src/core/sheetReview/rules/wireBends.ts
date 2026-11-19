import type { SheetIssue, SheetRule } from '../types';

/** How many corners a run may turn before it is hard to follow. */
const MANY = 6;

/** A run with many corners: hard to follow by eye. */
export const wireBends: SheetRule = {
  id: 'wire.bends',
  title: 'A wire of many corners',
  what: `A run that turns more than ${MANY} corners between its pins.`,
  check({ nets }) {
    const issues: SheetIssue[] = [];
    for (const view of nets) for (const link of view.links) {
      const bends = link.points.length - 2;
      if (bends <= MANY) continue;
      const half = link.points[Math.floor(link.points.length / 2)];
      issues.push({ rule: this.id, severity: 'info', message: `${view.net.name} turns ${bends} corners from ${link.from.ref.partId} to ${link.to.ref.partId}.`, at: [half.x, half.y], parts: [...new Set([link.from.ref.partId, link.to.ref.partId])], nets: [view.net.name] });
    }
    return issues;
  },
};
