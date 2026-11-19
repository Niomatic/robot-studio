import type { ElectricalView, NetFacts } from './types';

/** A resistor from a signal to a supply rail: the pull-up, and the rail it pulls to. */
export interface Pullup { part: string; rail: NetFacts }

/** The pull-ups of a signal net: resistors with one end on it and the other on a rail. */
export function pullupsOf(view: ElectricalView, signal: NetFacts): Pullup[] {
  return signal.net.nodes.flatMap((node) => {
    if (view.role(node.partId) !== 'resistor') return [];
    const other = view.def(node.partId)?.pins?.find((pin) => pin.id !== node.pinId);
    const rail = other && view.netOf({ partId: node.partId, pinId: other.id });
    return rail?.kind === 'rail' ? [{ part: node.partId, rail }] : [];
  });
}

/** Whether a net is one line of an I²C bus: a pin on it says it is SDA or SCL, or its name does. */
export function i2cLine(view: ElectricalView, facts: NetFacts): 'SDA' | 'SCL' | null {
  for (const node of facts.net.nodes) {
    const functions = view.def(node.partId)?.pins?.find((pin) => pin.id === node.pinId)?.functions ?? [];
    if (functions.includes('I2C_SDA')) return 'SDA';
    if (functions.includes('I2C_SCL')) return 'SCL';
  }
  return /(^|[^A-Z])SDA($|[^A-Z])/i.test(facts.net.name) ? 'SDA' : /(^|[^A-Z])SCL($|[^A-Z])/i.test(facts.net.name) ? 'SCL' : null;
}
