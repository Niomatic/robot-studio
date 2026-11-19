import type { ElectricalIssue, ElectricalRule } from '../types';

const a = (amps: number) => `${Math.round(amps * 10) / 10} A`;

/**
 * A rail asked for more current than its supply may give, by what the loads' data states: their rated currents together (a
 * fault), or their stall currents together (the worst case, all at once: a note).
 */
export const railCurrent: ElectricalRule = {
  id: 'rail.current',
  title: 'Rail asked for too much current',
  what: 'A rail whose loads\' stated currents together are more than its supply\'s stated limit.',
  check({ nets }) {
    const issues: ElectricalIssue[] = [];
    for (const rail of nets) {
      const limit = rail.sources.reduce((sum, source) => sum + (source.limitA ?? 0), 0);
      if (rail.kind !== 'rail' || !limit || rail.sources.some((source) => source.limitA === undefined)) continue;
      const rated = rail.loads.reduce((sum, load) => sum + (load.ratedA ?? 0), 0), stall = rail.loads.reduce((sum, load) => sum + (load.stallA ?? 0), 0);
      const parts = [...new Set([...rail.sources.map((source) => source.part), ...rail.loads.filter((load) => load.ratedA || load.stallA).map((load) => load.part)])];
      if (rated > limit) issues.push({ rule: this.id, severity: 'warning', message: `${rail.net.name}'s loads are rated ${a(rated)} together; its supply gives ${a(limit)}.`, parts, nets: [rail.net.name] });
      else if (stall > limit) issues.push({ rule: this.id, severity: 'info', message: `${rail.net.name}'s loads stall at ${a(stall)} together, all at once — the worst case; its supply gives ${a(limit)}.`, parts, nets: [rail.net.name] });
    }
    return issues;
  },
};
