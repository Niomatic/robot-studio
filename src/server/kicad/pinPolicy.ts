import { electricalRole } from '@core/electricalRole';
import type { ModuleDef, ModuleLookup, PinDef, Project } from '@core/types';

export function batteryReturn(def: ModuleDef, pin: PinDef): boolean { return electricalRole(def) === 'battery' && pin.kind === 'ground'; }

export function nativePinFlags(def: ModuleDef, pin: PinDef): Record<string, boolean> {
  const returnSource = batteryReturn(def, pin);
  return {
    requires_power: pin.kind === 'power_in', provides_power: pin.kind === 'power_out',
    requires_ground: pin.kind === 'ground' && !returnSource, provides_ground: returnSource,
    is_bidirectional: pin.kind === 'io', is_input: pin.kind === 'input', is_output: pin.kind === 'output',
  };
}

export function intentionalUnused(pin: PinDef, matingContacts = false): boolean { return matingContacts || (pin.kind !== 'power_in' && pin.kind !== 'ground'); }

/** Records why a native no-connect or battery-return source exists; no rule severity is changed. */
export function sourcePinPolicy(project: Project, lookup: ModuleLookup, matingContacts = false) {
  const connected = new Set(project.nets.flatMap((net) => net.nodes.map((node) => `${node.partId}.${node.pinId}`)));
  return {
    version: 1,
    scope: matingContacts ? 'Carrier mating contacts; device power is checked in the whole-system design.' : 'Whole-system purchased-device pin types from the shared catalog.',
    noConnectPolicy: matingContacts ? 'Every unused mating contact is intentionally unconnected.' : 'Unused signal/passive/power-output pins are intentional NC, and so is any pin flagged not connected on the sheet. Other required power-input and ground pins remain unchecked-open findings.',
    pins: project.parts.flatMap((part) => {
      const def = lookup(part.moduleId);
      return (def?.pins ?? []).map((pin) => ({ partId: part.id, moduleId: part.moduleId, pinId: pin.id, catalogKind: pin.kind, connected: connected.has(`${part.id}.${pin.id}`), intentionalNoConnect: !connected.has(`${part.id}.${pin.id}`) && (intentionalUnused(pin, matingContacts) || !!part.schematic?.noConnect?.includes(pin.id)), ...(part.schematic?.noConnect?.includes(pin.id) ? { flaggedOnSheet: true } : {}), batteryReturnSource: def ? batteryReturn(def, pin) : false }));
    }),
  };
}
