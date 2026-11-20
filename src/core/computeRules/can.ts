import { interfaceCount } from '../compute';
import type { ComputeIssue, ComputeRule } from '../computeBudget';

/**
 * CAN devices joined to a computer (a wire between them, or a signal net) when it has no CAN port; or more CAN buses — told
 * apart by their CAN-high nets, a device wired by a wire alone counting as a bus of its own — or stated as needed than it has.
 */
export const computeCan: ComputeRule = {
  id: 'compute.can',
  title: 'CAN devices without a CAN port',
  what: 'CAN devices joined to a computer (a wire between them, or signal nets) when it has no CAN port, or more CAN buses joined or stated as needed than the CAN ports its maker states.',
  check({ computers }) {
    const issues: ComputeIssue[] = [];
    for (const c of computers) {
      const buses = new Set(c.can.map((device) => device.bus ?? `wire:${device.partId}`));
      const asked = Math.max(buses.size, ...c.needs.map((need) => need.can_buses ?? 0));
      if (!asked) continue;
      const ports = interfaceCount(c.profile, 'can');
      const who = `${c.partId} (${c.def.name})`;
      if (!ports.count && c.can.length) {
        issues.push({ rule: this.id, severity: 'error', message: `${c.can.map((d) => d.partId).join(', ')} ${c.can.length > 1 ? 'talk' : 'talks'} CAN and ${c.can.length > 1 ? 'are' : 'is'} joined to ${who}, which has ${ports.stated ? 'no CAN port' : 'no CAN port its data states'}.`, computer: c.partId, parts: [c.partId, ...c.can.map((d) => d.partId)] });
      } else if (asked > ports.count) {
        issues.push({ rule: this.id, severity: 'error', message: `${asked} CAN buses are ${buses.size === asked ? 'joined to' : 'needed on'} ${who}; it has ${ports.count} CAN port${ports.count === 1 ? '' : 's'}.`, computer: c.partId, parts: [c.partId, ...c.can.map((d) => d.partId)] });
      }
    }
    return issues;
  },
};
