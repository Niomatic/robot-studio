import type { ElectricalIssue, ElectricalRule } from '../types';

/** The names an enable, reset or boot pin goes by, as datasheets write them (KiCad's ~{RESET} is read as RESET). */
const CONTROL = /^(EN|CE|CHIP_?EN|ENABLE|RST|RESET|NRST|NRESET|MCLR|BOOT0?|PWRDN|SHDN|SLEEP)$/i;

/**
 * A bare chip's enable, reset or boot pin left open: it floats, and the chip starts or not as noise decides. A bought module pulls
 * its own; a pin flagged "not connected" was left open on purpose.
 */
export const enableOpen: ElectricalRule = {
  id: 'pin.control_open',
  title: 'Enable or reset left open',
  what: 'A bare chip\'s enable, reset or boot pin on no net and not flagged "not connected".',
  check(view) {
    const issues: ElectricalIssue[] = [];
    for (const part of view.project.parts) {
      if (view.role(part.id) !== 'chip') continue;
      for (const pin of view.def(part.id)?.pins ?? []) {
        const name = pin.name.replace(/[~{}/!#]/g, '');
        if (!CONTROL.test(name) || view.netOf({ partId: part.id, pinId: pin.id }) || part.schematic?.noConnect?.includes(pin.id)) continue;
        issues.push({ rule: this.id, severity: 'warning', message: `${part.id}.${pin.id} (${pin.name}) is left open: tie it where its datasheet says (often a pull-up to the supply), or flag it.`, parts: [part.id], pins: [`${part.id}.${pin.id}`] });
      }
    }
    return issues;
  },
};
