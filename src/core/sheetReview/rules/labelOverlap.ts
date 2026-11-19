import { pinKey } from '../../schematicDrawing';
import type { SheetIssue, SheetRule } from '../types';
import { extent, labelBox, middle, overlaps } from '../geometry';

/** A label written on another label, or across a symbol: neither can be read. */
export const labelOverlap: SheetRule = {
  id: 'label.overlap',
  title: 'Labels over each other',
  what: 'A net\'s label at a pin that lies on another label, or on another symbol with its pins and writing.',
  check({ symbols, nets }) {
    const labels = nets.flatMap((net) => net.labelEnds.map((end) => ({ net, end, box: labelBox(net, end) })));
    const issues: SheetIssue[] = [];
    const name = (label: (typeof labels)[number]) => `the ${label.net.labelText} label of ${pinKey(label.end.ref)}`;
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i], b = labels[j];
        if (!overlaps(a.box, b.box)) continue;
        issues.push({ rule: this.id, severity: 'warning', message: `${name(a)} lies on ${name(b)}.`, at: middle(a.box), parts: [...new Set([a.end.ref.partId, b.end.ref.partId])], nets: [...new Set([a.net.net.name, b.net.net.name])] });
      }
      const label = labels[i], sym = symbols.find((item) => item.part.id !== label.end.ref.partId && overlaps(label.box, extent(item)));
      if (sym) issues.push({ rule: this.id, severity: 'warning', message: `${name(label)} runs into ${sym.part.id}.`, at: middle(label.box), parts: [label.end.ref.partId, sym.part.id], nets: [label.net.net.name] });
    }
    return issues;
  },
};
