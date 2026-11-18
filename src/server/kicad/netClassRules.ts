import { pcbConfiguration } from '@core/pcbConfiguration';
import type { CircuitElement } from '@core/boardCircuit';
import type { Pcb, Project } from '@core/types';

interface NativeClass { name: string; clearance?: number; track_width?: number; via_drill?: number; via_diameter?: number; priority?: number; [key: string]: unknown }
export interface NativeNetSettings { classes: NativeClass[]; netclass_assignments?: Record<string, string[]>; netclass_patterns?: { pattern: string; netclass: string }[] }
export const expressionString = (value: string) => `'${value.replace(/'/g, "\\'")}'`;
export function netCondition(net: Project['nets'][number], nets: Project['nets']): string {
  if (net.name.endsWith('\\') || nets.some((other) => other.id !== net.id && other.name.toLocaleUpperCase('en-US') === net.name.toLocaleUpperCase('en-US'))) throw new Error(`KiCad cannot express an unambiguous literal rule for net ${net.id}. Rename that net.`);
  return `${expressionString(net.name)} == A.NetName`;
}

/** Explicit assignments retain literal net names instead of interpreting them as wildcard patterns. */
export function configureNativeNetClasses(settings: NativeNetSettings, pcb: Pcb, nets: Project['nets'], circuit: CircuitElement[]): void {
  const saved = pcb.netClasses;
  if (!saved?.classes.length) return;
  const { rules } = pcbConfiguration(pcb);
  const definitions = new Map(saved.classes.map((item) => [item.id, item]));
  const assigned = new Map(saved.assignments.map((item) => [item.netId, item.classId]));
  if (saved.assignments.some((item) => !nets.some((net) => net.id === item.netId))) throw new Error('Native net-class export requires the board-scoped canonical nets.');
  const widths = new Map(circuit.filter((item) => item.type === 'source_net').map((item) => [String(item.name), Number(item.trace_width)]));
  const usedNames = new Set(saved.classes.map((item) => item.name.toLocaleUpperCase('en-US')));
  const generated = settings.classes.map((item, index) => {
    let name = item.name, suffix = index + 1;
    while (usedNames.has(name.toLocaleUpperCase('en-US'))) name = `Board routing ${suffix++}`;
    usedNames.add(name.toLocaleUpperCase('en-US')); return { ...item, name };
  });
  settings.netclass_patterns = [];
  settings.netclass_assignments = Object.fromEntries(nets.map((net) => {
    const definition = definitions.get(assigned.get(net.id) ?? '');
    const name = definition?.name ?? generated.find((item) => item.track_width === widths.get(net.name))?.name ?? 'Default';
    return [net.name, [name]];
  }));
  // Generated width classes remain for unassigned nets; explicit class properties take priority.
  settings.classes = [...generated, ...saved.classes.map((item, index) => ({
    name: item.name, priority: index, clearance: item.clearance, track_width: item.trackWidth,
    via_drill: item.viaDrill ?? rules.viaDrill, via_diameter: item.viaDiameter ?? rules.viaDiameter,
  }))];
}

/** Native custom constraints enforce dimensions; net-class routing preferences alone do not. */
export function nativeNetClassRules(pcb: Pcb, nets: Project['nets'], circuit: CircuitElement[] = []): string {
  const saved = pcb.netClasses;
  if (!saved?.classes.length) return '';
  const { rules } = pcbConfiguration(pcb);
  const defaults = `(rule "Unassigned track width" (constraint track_width (min ${Math.min(rules.signalWidth, rules.powerWidth)}mm)))\n`
    + `(rule "Default through-via copper" (condition "A.Type == 'Via'") (constraint via_diameter (min ${rules.viaDiameter}mm)) (constraint annular_width (min ${(rules.viaDiameter - rules.viaDrill) / 2}mm)))\n`;
  const widths = new Map(circuit.filter((item) => item.type === 'source_net').map((item) => [String(item.name), Number(item.trace_width)]));
  const unassigned = nets.filter((net) => !saved.assignments.some((item) => item.netId === net.id) && widths.has(net.name)).map((net) => {
    const minimum = widths.get(net.name)!;
    if (!Number.isFinite(minimum) || minimum < .1 || minimum > 10) throw new Error('Native default width constraints require canonical source-net dimensions.');
    return `(rule ${JSON.stringify(`Unassigned net ${net.id} width`)} (condition ${JSON.stringify(netCondition(net, nets))}) (constraint track_width (min ${minimum}mm) (opt ${minimum}mm)))\n`;
  }).join('');
  return defaults + unassigned + saved.assignments.map((assignment) => {
    const net = nets.find((net) => net.id === assignment.netId), definition = saved.classes.find((item) => item.id === assignment.classId);
    if (!net || !definition) throw new Error('A native net-class rule refers to a missing class or board net.');
    const condition = netCondition(net, nets);
    return `(rule ${JSON.stringify(`Net class ${definition.id} width: ${net.id}`)} (condition ${JSON.stringify(condition)}) (constraint track_width (min ${definition.minWidth}mm) (opt ${definition.trackWidth}mm) (max ${definition.maxWidth}mm)))\n`
      + `(rule ${JSON.stringify(`Net class ${definition.id} via: ${net.id}`)} (condition ${JSON.stringify(`(${condition}) && A.Type == 'Via'`)}) (constraint via_diameter (min ${definition.viaDiameter ?? rules.viaDiameter}mm)) (constraint hole_size (min ${definition.viaDrill ?? rules.viaDrill}mm)) (constraint annular_width (min ${((definition.viaDiameter ?? rules.viaDiameter) - (definition.viaDrill ?? rules.viaDrill)) / 2}mm)))\n`;
  }).join('');
}
