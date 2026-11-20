import type { ComputeIssue, ComputeRule } from '../computeBudget';

/**
 * A computer on a rail whose voltage — or the most it reaches, a battery fully charged — is outside the supply voltage its
 * maker states. Below it the computer does not start: an error here, where the net check calls a low supply a warning. Above
 * it, what the supply pin's own range already catches at the rail's nominal voltage is an error of the net checks, not told
 * twice here.
 */
export const computeSupplyRange: ComputeRule = {
  id: 'compute.supply_range',
  title: 'Computer on the wrong voltage',
  what: "A computer whose supply rail's voltage, or the most it reaches (a full battery), is outside the input voltage range its maker states.",
  check({ computers }) {
    const issues: ComputeIssue[] = [];
    for (const c of computers) {
      const range = c.profile.power?.supply_V;
      if (!range) continue;
      for (const feed of c.feeds) {
        if (feed.volts === null) continue;
        const peak = feed.peak ?? feed.volts;
        const vmax = feed.pinRange?.vmax;
        const said = feed.from === 'name' ? ' (by its name)' : '';
        const who = `${c.partId} (${c.def.name})`;
        if (feed.volts < range.min - 1e-6) {
          issues.push({ rule: this.id, severity: 'error', message: `${feed.net} carries ${feed.volts} V${said}; ${who} needs ${range.min}–${range.max} V at ${feed.pin} and does not start below it.`, computer: c.partId, parts: [c.partId], nets: [feed.net] });
        } else if (peak > range.max + 1e-6 && !(vmax !== undefined && feed.volts > vmax + 1e-6)) {
          const full = peak > feed.volts ? `reaches ${peak} V (its battery fully charged)` : `carries ${feed.volts} V${said}`;
          issues.push({ rule: this.id, severity: 'error', message: `${feed.net} ${full}; ${who} takes at most ${range.max} V at ${feed.pin}.`, computer: c.partId, parts: [c.partId], nets: [feed.net] });
        }
      }
    }
    return issues;
  },
};
