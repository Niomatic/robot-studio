import { electricalRole } from '../electricalRole';
import type { ModuleDef, ModuleLookup, PinDef, PinRef, Project } from '../types';
import type { ElectricalView, Level, Load, NetFacts, PartRole, Source } from './types';

const number = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

/** What a supply's name says it is: "+3V3" 3.3 V, "+5V" 5 V, "12V" 12 V, "+3.3V" 3.3 V. Null for any other name. */
export function voltsOfName(name: string): number | null {
  const match = /^\+?(\d+)(?:V(\d+)|(?:\.(\d+))?V)$/i.exec(name.trim());
  if (!match) return null;
  return Number(`${match[1]}.${match[2] ?? match[3] ?? '0'}`);
}

/** What a part is to the review, by its module. */
export function roleOf(def: ModuleDef | undefined): PartRole {
  if (!def?.pins?.length) return 'other';
  const role = electricalRole(def);
  if (role === 'actuator') return 'motor';
  if (role === 'battery') return 'battery';
  if (def.category === 'passive') return def.refPrefix === 'C' ? 'capacitor' : def.refPrefix === 'L' ? 'inductor' : def.refPrefix === 'R' ? 'resistor' : 'other';
  if (def.category === 'connector') return 'connector';
  // A part of KiCad's libraries, or one defined here, is soldered to the board bare; a catalogue module is bought whole.
  return /^(kicad|component)\./.test(def.id) ? 'chip' : 'board';
}

const key = (ref: PinRef) => `${ref.partId}.${ref.pinId}`;

/** The design as every electrical rule reads it (brief 196, B). */
export function electricalView(project: Project, lookup: ModuleLookup): ElectricalView {
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  const defs = new Map(project.parts.map((part) => [part.id, lookup(part.moduleId)]));
  const pinDef = (ref: PinRef): PinDef | undefined => defs.get(ref.partId)?.pins?.find((pin) => pin.id === ref.pinId);
  const nets: NetFacts[] = project.nets.map((net) => {
    const pins = net.nodes.map((node) => ({ node, pin: pinDef(node), def: defs.get(node.partId) }));
    const sources: Source[] = pins.flatMap(({ node, pin, def }) => {
      if (pin?.kind !== 'power_out' || pin.voltage === undefined) return [];
      const peak = roleOf(def) === 'battery' ? number(def?.specs.full_V) ?? pin.voltage : pin.voltage;
      const limitA = number(def?.specs.continuous_current_A) ?? number(def?.specs.max_current_A);
      return [{ pin: key(node), part: node.partId, volts: pin.voltage, peak, ...(limitA !== undefined ? { limitA } : {}) }];
    });
    const loads: Load[] = pins.flatMap(({ node, pin, def }) => {
      if (pin?.kind !== 'power_in') return [];
      const ratedA = number(def?.specs.rated_current_A), stallA = number(def?.specs.stall_current_A);
      return [{ pin: key(node), part: node.partId, ...(pin.vmin !== undefined ? { vmin: pin.vmin } : {}), ...(pin.vmax !== undefined ? { vmax: pin.vmax } : {}), ...(ratedA !== undefined ? { ratedA } : {}), ...(stallA !== undefined ? { stallA } : {}) }];
    });
    const ground = pins.some(({ pin }) => pin?.kind === 'ground');
    const named = voltsOfName(net.name);
    if (ground) return { net, kind: 'ground', sources, loads, volts: 0, peak: 0, from: 'ground' };
    if (sources.length) return { net, kind: 'rail', sources, loads, volts: Math.max(...sources.map((s) => s.volts)), peak: Math.max(...sources.map((s) => s.peak)), from: 'source' };
    if (loads.length || named !== null) return { net, kind: 'rail', sources, loads, volts: named, peak: named, from: named !== null ? 'name' : null };
    return { net, kind: 'signal', sources, loads, volts: null, peak: null, from: null };
  });
  const byPin = new Map<string, NetFacts>();
  for (const facts of nets) for (const node of facts.net.nodes) byPin.set(key(node), facts);
  const levels = new Map<string, Level | null>();
  const role = (id: string) => roleOf(defs.get(id));
  const level = (id: string): Level | null => {
    if (levels.has(id)) return levels.get(id)!;
    const def = defs.get(id);
    let found: Level | null = null;
    if (def?.programmable) found = { volts: def.programmable.logicVoltage, from: 'stated' };
    else if (role(id) === 'chip' || role(id) === 'board') {
      // Its I/O swings to the lowest supply it is given, as it does for most logic.
      const supplies = (def?.pins ?? []).filter((pin) => pin.kind === 'power_in').flatMap((pin) => byPin.get(`${id}.${pin.id}`)?.volts ?? []);
      if (supplies.length) found = { volts: Math.min(...supplies), from: 'supply' };
    }
    levels.set(id, found);
    return found;
  };
  return { project, lookup, nets, netOf: (ref) => byPin.get(key(ref)), part: (id) => parts.get(id), def: (id) => defs.get(id), role, level };
}
