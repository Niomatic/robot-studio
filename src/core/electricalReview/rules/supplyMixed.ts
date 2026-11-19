import type { ElectricalIssue, ElectricalRule } from '../types';

/** Two supplies of different voltages on one rail: they fight, and one of them is damaged. */
export const supplyMixed: ElectricalRule = {
  id: 'supply.mixed',
  title: 'Supplies fight on a rail',
  what: 'A rail driven by supply outputs of different voltages.',
  check({ nets }) {
    const issues: ElectricalIssue[] = [];
    for (const rail of nets) {
      const volts = [...new Set(rail.sources.map((source) => Math.round(source.volts * 100) / 100))];
      if (volts.length < 2) continue;
      issues.push({ rule: this.id, severity: 'error', message: `${rail.net.name} is driven by ${rail.sources.map((source) => `${source.pin} (${source.volts} V)`).join(' and ')}.`, parts: [...new Set(rail.sources.map((source) => source.part))], pins: rail.sources.map((source) => source.pin), nets: [rail.net.name] });
    }
    return issues;
  },
};
