import { i2cLine, pullupsOf } from '../pullups';
import type { ElectricalIssue, ElectricalRule } from '../types';

/** An I²C line with no pull-up: open-drain outputs can pull it low but nothing pulls it high, and the bus never works. */
export const i2cPullup: ElectricalRule = {
  id: 'i2c.pullup',
  title: 'I²C line without a pull-up',
  what: 'An I²C line (SDA, SCL) with no resistor to a supply rail.',
  check(view) {
    const issues: ElectricalIssue[] = [];
    for (const facts of view.nets) {
      if (facts.kind !== 'signal') continue;
      const line = i2cLine(view, facts);
      if (!line || pullupsOf(view, facts).length) continue;
      const parts = [...new Set(facts.net.nodes.map((node) => node.partId))];
      // A bought module on the bus often has its own pull-ups: then the line may well work — said, not counted as a fault.
      const boards = parts.filter((id) => view.role(id) === 'board');
      issues.push(boards.length
        ? { rule: this.id, severity: 'info', message: `${facts.net.name} (${line}) has no pull-up here; ${boards.join(', ')} may carry its own, as many modules do — check its data.`, parts, nets: [facts.net.name] }
        : { rule: this.id, severity: 'warning', message: `${facts.net.name} (${line}) has no pull-up: put a resistor (2.2–10 kΩ) from it to the bus's supply.`, parts, nets: [facts.net.name] });
    }
    return issues;
  },
};
