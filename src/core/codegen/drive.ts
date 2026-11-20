import { pinAssignments, type PinAssignment } from '../pinmap';
import type { Category, ModuleDef, ModuleLookup, PinDef, Project } from '../types';

/**
 * How a controller commands the robot, read from the wiring: the devices its signal pins reach, and for the
 * part that drives a joint — a servo, a motor — whether its signal lands on a pin of the controller itself or
 * on a channel of a driver the controller reaches.
 */

export type BusKind = 'i2c' | 'spi' | 'uart' | 'pwm' | 'gpio';

export interface BusDevice {
  /** Part id. */
  part: string;
  /** What it is: its module's name. */
  name: string;
  category: Category;
  /** How the controller is wired to it. */
  links: BusKind[];
  /** Its I²C address as its module states it. A part strapped to another address is not known to the design yet. */
  address?: number;
  /** Present when the module names more than one address: what it says. */
  addressNote?: string;
}

export type Drive =
  /** Its signal is on a pin of the controller. */
  | { via: 'pin'; pin: string; define: string; gpio: string }
  /** Its signal is on an output of a driver the controller reaches: the driver, that output, and its number. */
  | { via: 'channel'; device: string; pin: string; channel: number }
  /** The controller cannot command it, and why. */
  | { via: 'none'; why: string };

export interface Reach {
  controller: string;
  devices: BusDevice[];
  /** How the part that drives a joint is commanded from this controller. */
  driveOf(actuator: string | undefined): Drive;
}

/** Parts that are wired to a controller without being a device its program talks to. */
const NOT_A_DEVICE = new Set<Category>(['passive', 'connector', 'wire', 'motor', 'fastener', 'structure', 'custom']);

const BUS_OF: [RegExp, BusKind][] = [
  [/^I2C_/, 'i2c'],
  [/^SPI_/, 'spi'],
  [/^UART_/, 'uart'],
  [/^PWM$/, 'pwm'],
];

function busOf(...pins: (PinDef | undefined)[]): BusKind {
  for (const [pattern, kind] of BUS_OF) if (kind !== 'pwm' && pins.some((p) => p?.functions?.some((f) => pattern.test(f)))) return kind;
  return 'gpio';
}

/** The first address a module's `i2c_address` names ("0x40", 64, "0x40; A0 bridge gives 0x41"). */
function addressOf(def: ModuleDef): { address?: number; addressNote?: string } {
  const raw = def.specs.i2c_address;
  if (typeof raw === 'number') return Number.isInteger(raw) && raw > 0 && raw < 128 ? { address: raw } : {};
  if (typeof raw !== 'string') return {};
  const found = raw.match(/0x[0-9a-f]{1,2}/gi) ?? [];
  const first = found[0];
  if (!first) return {};
  const address = Number.parseInt(first, 16);
  if (!(address > 0 && address < 128)) return {};
  return { address, ...(found.length > 1 ? { addressNote: raw } : {}) };
}

/** The number a pin's name ends in: "PWM5" → 5, "OUT1" → 1; -1 when it ends in none. */
const trailingNumber = (id: string): number => {
  const m = id.match(/(\d+)$/);
  return m ? Number(m[1]) : -1;
};

const isSignal = (pin: PinDef): boolean => pin.kind !== 'power_in' && pin.kind !== 'power_out' && pin.kind !== 'ground';

export function controllerReach(project: Project, lookup: ModuleLookup, controllerId: string): Reach {
  const controller = project.parts.find((p) => p.id === controllerId);
  const controllerDef = controller && lookup(controller.moduleId);
  const assigned: PinAssignment[] = controller && controllerDef ? pinAssignments(project, lookup, controllerId) : [];
  const defOf = (partId: string): ModuleDef | undefined => {
    const part = project.parts.find((p) => p.id === partId);
    return part && lookup(part.moduleId);
  };
  const pinOf = (ref: string): { part: string; pin: string; def?: PinDef } => {
    const at = ref.indexOf('.');
    const [part, pin] = [ref.slice(0, at), ref.slice(at + 1)];
    return { part, pin, def: defOf(part)?.pins?.find((x) => x.id === pin) };
  };

  // Everything a wired signal pin of the controller reaches, part by part, in the order of the project's parts.
  const links = new Map<string, Set<BusKind>>();
  for (const a of assigned) {
    const own = controllerDef?.pins?.find((p) => p.id === a.pinId);
    for (const ref of a.peers) {
      const peer = pinOf(ref);
      const def = defOf(peer.part);
      if (peer.part === controllerId || !def || NOT_A_DEVICE.has(def.category)) continue;
      if (!links.has(peer.part)) links.set(peer.part, new Set());
      links.get(peer.part)!.add(busOf(own, peer.def));
    }
  }
  const devices: BusDevice[] = project.parts.flatMap((part) => {
    const kinds = links.get(part.id);
    const def = kinds && lookup(part.moduleId);
    if (!kinds || !def) return [];
    return [{ part: part.id, name: def.name, category: def.category, links: [...kinds].sort(), ...(kinds.has('i2c') ? addressOf(def) : {}) }];
  });
  const reached = new Set(devices.map((d) => d.part));

  const driveOf = (actuator: string | undefined): Drive => {
    if (!actuator) return { via: 'none', why: 'nothing drives it' };
    const def = defOf(actuator);
    if (!def) return { via: 'none', why: `${actuator} is not in the project` };
    const signals = (def.pins ?? []).filter(isSignal);
    if (!signals.length) return { via: 'none', why: `${actuator} has no signal pin` };
    // Its signal pins, each with the other pins on its net.
    const nets = signals.flatMap((pin) => {
      const net = project.nets.find((n) => n.nodes.some((nd) => nd.partId === actuator && nd.pinId === pin.id));
      return net ? [{ pin, peers: net.nodes.filter((nd) => !(nd.partId === actuator && nd.pinId === pin.id)) }] : [];
    });
    if (!nets.some((n) => n.peers.length)) return { via: 'none', why: `${actuator} is not wired` };
    for (const n of nets) {
      const direct = assigned.find((a) => a.peers.includes(`${actuator}.${n.pin.id}`));
      if (direct) return { via: 'pin', pin: direct.pinId, define: direct.define, gpio: direct.gpio };
    }
    // Through a driver the controller reaches — not through another controller: that one runs a program of its own.
    for (const n of nets) {
      const through = n.peers.find((nd) => reached.has(nd.partId) && !defOf(nd.partId)?.programmable);
      if (through) return { via: 'channel', device: through.partId, pin: through.pinId, channel: trailingNumber(through.pinId) };
    }
    const others = [...new Set(nets.flatMap((n) => n.peers.map((nd) => nd.partId)))];
    const other = others.find((id) => defOf(id)?.programmable);
    if (other) return { via: 'none', why: `${other} commands it: ${reached.has(other) ? `tell ${other} over the link to it` : `${controllerId} is not wired to ${other}`}` };
    return { via: 'none', why: `it is wired to ${others.slice(0, 3).join(', ')}, which ${controllerId} does not reach` };
  };

  return { controller: controllerId, devices, driveOf };
}
