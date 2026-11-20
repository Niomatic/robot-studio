import type { ComputeIssue, ComputeRule } from '../computeBudget';

const w = (watts: number) => `${Math.round(watts * 10) / 10} W`;

/**
 * A computer whose supply rail cannot give what it draws at its peak — with what is mounted on it and what else the rail
 * feeds — by what the supplies' and the loads' data state; and a computer whose supply input is not wired.
 */
export const computePower: ComputeRule = {
  id: 'compute.power',
  title: 'Computer not fed enough power',
  what: "A computer whose supply rail's stated current, at its voltage, is less than the computer's stated peak power (with the accelerators on it and the rail's other loads); or whose supply input is not wired.",
  check({ computers }) {
    const issues: ComputeIssue[] = [];
    for (const c of computers) {
      const who = `${c.partId} (${c.def.name})`;
      if (!c.supplyPins.length) continue;
      if (!c.feeds.length) {
        // Not wired at all is a part still being placed: a note. Wired, but not its supply: a fault to be told.
        issues.push({ rule: this.id, severity: c.wired ? 'warning' : 'info', message: `${who} is fed by no supply rail yet: its supply input ${c.supplyPins.map((pin) => `${c.partId}.${pin}`).join(' / ')} is not wired.`, computer: c.partId, parts: [c.partId] });
        continue;
      }
      if (c.draw_W === undefined) {
        const missing = [c.profile.power?.max_W === undefined ? c.def.name : null, ...c.accelerators.filter((a) => a.profile.power?.max_W === undefined).map((a) => a.name)].filter(Boolean);
        issues.push({ rule: this.id, severity: 'info', message: `${who}'s power cannot be judged: ${missing.join(', ')} states no peak power in its data sheet.`, computer: c.partId, parts: [c.partId] });
        continue;
      }
      const stacked = c.accelerators.length ? ` with ${c.accelerators.map((a) => a.partId).join(', ')} on it` : '';
      for (const feed of c.feeds) {
        if (feed.available_W === undefined) {
          const silent = feed.sources.filter((s) => s.limitA === undefined).map((s) => s.part);
          issues.push({ rule: this.id, severity: 'info', message: feed.sources.length
            ? `${who} draws up to ${w(c.draw_W)}${stacked} from ${feed.net}; ${silent.join(', ')} states no current it may give, so it cannot be judged whether the rail carries it.`
            : `${who} draws up to ${w(c.draw_W)}${stacked} from ${feed.net}, which has no supply on it.`, computer: c.partId, parts: [c.partId, ...silent], nets: [feed.net] });
          continue;
        }
        const supplies = feed.sources.map((s) => `${s.part} ${s.limitA} A at ${s.volts} V`).join(', ');
        const unknown = feed.othersUnknown.length ? ` (and ${feed.othersUnknown.length} more load${feed.othersUnknown.length > 1 ? 's' : ''} stating no current)` : '';
        if (c.draw_W > feed.available_W) {
          issues.push({ rule: this.id, severity: 'error', message: `${feed.net} gives ${w(feed.available_W)} (${supplies}); ${who} draws up to ${w(c.draw_W)} at its peak${stacked} — more than the rail can give.`, computer: c.partId, parts: [c.partId, ...feed.sources.map((s) => s.part)], nets: [feed.net] });
        } else if (c.draw_W + feed.others_W > feed.available_W) {
          issues.push({ rule: this.id, severity: 'warning', message: `${feed.net} gives ${w(feed.available_W)} (${supplies}); ${who} draws up to ${w(c.draw_W)}${stacked} and the rail's other loads ${w(feed.others_W)}${unknown} — together more than it can give.`, computer: c.partId, parts: [c.partId, ...feed.sources.map((s) => s.part)], nets: [feed.net] });
        }
      }
    }
    return issues;
  },
};
