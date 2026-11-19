import type { ElectricalIssue, ElectricalRule } from '../types';

/** How much of its rated voltage a capacitor is used to at most, as designers derate it. */
const DERATE = 0.8;

/** A capacitor across more than it is rated for — it fails, a tantalum one in flames — or too close to its rating. */
export const capacitorRating: ElectricalRule = {
  id: 'capacitor.rating',
  title: 'Capacitor past its rating',
  what: `A capacitor whose two nets are further apart than its rated voltage, or more than ${DERATE * 100} % of it.`,
  check(view) {
    const issues: ElectricalIssue[] = [];
    for (const part of view.project.parts) {
      const def = view.def(part.id), rated = def?.specs.rated_voltage_V;
      if (view.role(part.id) !== 'capacitor' || typeof rated !== 'number' || (def?.pins?.length ?? 0) !== 2) continue;
      const [a, b] = def!.pins!.map((pin) => view.netOf({ partId: part.id, pinId: pin.id }));
      if (!a || !b || a.peak === null || b.peak === null) continue;
      const across = Math.abs(a.peak - b.peak);
      if (across > rated) issues.push({ rule: this.id, severity: 'error', message: `${part.id} is rated ${rated} V and sits across ${across} V (${a.net.name} to ${b.net.name}).`, parts: [part.id], nets: [a.net.name, b.net.name] });
      else if (across > rated * DERATE) issues.push({ rule: this.id, severity: 'warning', message: `${part.id} is rated ${rated} V and sits across ${across} V — more than ${DERATE * 100} % of it: take a higher rating.`, parts: [part.id], nets: [a.net.name, b.net.name] });
    }
    return issues;
  },
};
