import { frameGeometry } from '../../schematicFrame';
import type { SheetIssue, SheetRule } from '../types';
import { extent, middle, overlaps } from '../geometry';

/** A symbol past the page's border, or on its title block: it is not printed, or it covers the page's name. */
export const outsideFrame: SheetRule = {
  id: 'symbol.outside_frame',
  title: 'Outside the frame',
  what: 'On a page with a frame: a symbol past its border, or over its title block.',
  check({ symbols, frame }) {
    if (!frame) return [];
    const { inner, title } = frameGeometry(frame);
    const issues: SheetIssue[] = [];
    for (const sym of symbols) {
      const box = extent(sym);
      if (box.x0 < inner.x0 || box.y0 < inner.y0 || box.x1 > inner.x1 || box.y1 > inner.y1) issues.push({ rule: this.id, severity: 'warning', message: `${sym.part.id} reaches past the page's border.`, at: middle(box), parts: [sym.part.id] });
      else if (overlaps(box, title)) issues.push({ rule: this.id, severity: 'warning', message: `${sym.part.id} lies on the title block.`, at: middle(box), parts: [sym.part.id] });
    }
    return issues;
  },
};
