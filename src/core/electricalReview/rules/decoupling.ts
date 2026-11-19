import type { ElectricalIssue, ElectricalRule } from '../types';

/**
 * A bare chip's supply pin with no capacitor from its rail to ground: its supply sags and rings when it switches. A bought module
 * brings its own decoupling, so only parts soldered here bare are asked.
 */
export const decoupling: ElectricalRule = {
  id: 'supply.decoupling',
  title: 'Chip without decoupling',
  what: 'A bare chip\'s supply input on a rail that has no capacitor to ground.',
  check(view) {
    const issues: ElectricalIssue[] = [];
    const decoupled = new Set<string>();
    for (const part of view.project.parts) {
      if (view.role(part.id) !== 'capacitor') continue;
      const ends = (view.def(part.id)?.pins ?? []).map((pin) => view.netOf({ partId: part.id, pinId: pin.id }));
      if (ends.some((end) => end?.kind === 'ground')) for (const end of ends) if (end?.kind === 'rail') decoupled.add(end.net.id);
    }
    for (const part of view.project.parts) {
      if (view.role(part.id) !== 'chip') continue;
      for (const pin of view.def(part.id)?.pins ?? []) {
        if (pin.kind !== 'power_in') continue;
        const rail = view.netOf({ partId: part.id, pinId: pin.id });
        if (!rail || rail.kind !== 'rail' || decoupled.has(rail.net.id)) continue;
        issues.push({ rule: this.id, severity: 'warning', message: `${part.id}.${pin.id} is supplied by ${rail.net.name}, which has no capacitor to ground: put one (100 nF) by the pin.`, parts: [part.id], pins: [`${part.id}.${pin.id}`], nets: [rail.net.name] });
      }
    }
    return issues;
  },
};
