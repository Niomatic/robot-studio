import type { SheetIssue, SheetRule } from '../types';
import { bodies, crossesInside } from '../geometry';

/** A wire drawn across a symbol: a reader takes it for a connection of that symbol, or loses it. */
export const wireThroughSymbol: SheetRule = {
  id: 'wire.through_symbol',
  title: 'A wire across a symbol',
  what: 'A wire that runs across the inside of a symbol.',
  check({ symbols, nets }) {
    const issues: SheetIssue[] = [];
    for (const view of nets) for (const sym of symbols) {
      const piece = view.segments.find((segment) => bodies(sym).some((box) => crossesInside(segment, box)));
      if (!piece) continue;
      issues.push({ rule: this.id, severity: 'warning', message: `${view.net.name} runs across ${sym.part.id}.`, at: [(piece[0].x + piece[1].x) / 2, (piece[0].y + piece[1].y) / 2], parts: [sym.part.id], nets: [view.net.name] });
    }
    return issues;
  },
};
