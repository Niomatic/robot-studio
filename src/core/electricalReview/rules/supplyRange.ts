import type { ElectricalIssue, ElectricalRule } from '../types';

const v = (volts: number) => `${Math.round(volts * 100) / 100} V`;

/** A supply input given more than it takes — it is damaged — or less than it needs to work. */
export const supplyRange: ElectricalRule = {
  id: 'supply.range',
  title: 'Supply out of range',
  what: 'A supply input on a rail whose voltage is outside the range its module accepts (at its peak: a battery fully charged).',
  check({ nets }) {
    const issues: ElectricalIssue[] = [];
    for (const rail of nets) {
      if (rail.kind !== 'rail' || rail.volts === null || rail.peak === null) continue;
      // A voltage read from the net's name is what somebody meant, not what a source gives: it is said less firmly.
      const sure = rail.from === 'source', gives = rail.peak > rail.volts ? `up to ${v(rail.peak)}` : v(rail.volts);
      for (const load of rail.loads) {
        const range = `${load.vmin ?? '…'}–${load.vmax ?? '…'} V`;
        if (load.vmax !== undefined && rail.peak > load.vmax + 0.05) issues.push({ rule: this.id, severity: sure ? 'error' : 'warning', message: `${load.pin} takes ${range}; ${rail.net.name} gives ${gives}${sure ? '' : ' (by its name)'}.`, parts: [load.part], pins: [load.pin], nets: [rail.net.name] });
        else if (load.vmin !== undefined && rail.volts < load.vmin - 0.05) issues.push({ rule: this.id, severity: 'warning', message: `${load.pin} needs at least ${v(load.vmin)}; ${rail.net.name} gives ${v(rail.volts)}${sure ? '' : ' (by its name)'}.`, parts: [load.part], pins: [load.pin], nets: [rail.net.name] });
      }
    }
    return issues;
  },
};
