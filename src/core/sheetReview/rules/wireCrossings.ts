import type { SheetNet } from '../../schematicDrawing';
import type { SheetIssue, SheetRule } from '../types';

/** How many other wires a net may cross before it tangles the page. */
const MANY = 3;

/** How many times each net crosses another's wires. A crossing hops on the horizontal wire, so it is counted on both nets there. */
export function crossings(nets: SheetNet[]): Map<string, number> {
  const crossed = new Map<string, number>();
  const count = (id: string) => crossed.set(id, (crossed.get(id) ?? 0) + 1);
  for (const view of nets) for (const hop of view.hops) {
    count(view.net.id);
    const other = nets.find((item) => item !== view && item.segments.some(([a, b]) => a.x === b.x && a.x === hop.x && Math.min(a.y, b.y) < hop.y && Math.max(a.y, b.y) > hop.y));
    if (other) count(other.net.id);
  }
  return crossed;
}

/** A net that crosses many others: the page tangles there. Each crossing is drawn with a hop, so it is never taken for a joint. */
export const wireCrossings: SheetRule = {
  id: 'wire.crossings',
  title: 'A wire of many crossings',
  what: `A net whose wires cross other nets' more than ${MANY} times.`,
  check({ nets }) {
    const crossed = crossings(nets), issues: SheetIssue[] = [];
    for (const view of nets) {
      const times = crossed.get(view.net.id) ?? 0;
      if (times <= MANY) continue;
      const at = view.hops[0] ?? view.segments[0]?.[0];
      issues.push({ rule: this.id, severity: 'info', message: `${view.net.name} crosses other wires ${times} times.`, at: at ? [at.x, at.y] : [0, 0], nets: [view.net.name] });
    }
    return issues;
  },
};
