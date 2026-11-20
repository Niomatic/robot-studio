import type { MechPort, PinDef, Primitive, Programmable, Vec2 } from '../../types';
import { box, COLOR, cyl, pin, pins, type PinSeed } from '../helpers';

/**
 * What the computers of the catalogue share (brief 217, L1). Their shapes are envelopes of the sizes their makers state — a
 * kit as its carrier, module and heat sink; a module as its plate — not models of their parts. Their pins are the 40-pin
 * header where the board has one, in physical order 1 … 40, and the supply input; mounting holes only where a drawing gives
 * their place.
 */

/** A Linux computer: code is copied to it, not flashed from here. */
export const LINUX: Programmable = {
  platform: 'linux',
  logicVoltage: 3.3,
  upload: { via: 'on-device', note: 'It runs Linux: copy the files to it (SSH, or its storage) and run them there. Nothing is compiled or flashed from here.' },
};

/**
 * A 40-pin header, by signal name in physical order 1 … 40: "3V3" and "5V" are what the board gives out (power_out) unless
 * `fedFrom5V` says its 5 V pins can feed it, "GND" ground, the rest signals with the functions the maker names. `pos` places
 * pin 1 and the header's direction: `pin1` where pin 1 is, `along` from one pair to the next, `across` from pin 1 to pin 2.
 */
export function header40(names: readonly (string | [name: string, functions: string[]])[], opts: { fedFrom5V?: true | [number, number]; pos?: { pin1: Vec2; along: Vec2; across: Vec2 } } = {}): PinSeed[] {
  if (names.length !== 40) throw new Error(`A 40-pin header has 40 pins, not ${names.length}.`);
  return names.map((entry, i): PinSeed => {
    const [name, functions] = typeof entry === 'string' ? [entry, undefined] : entry;
    const side = i % 2 === 0 ? ('left' as const) : ('right' as const);
    const pos = opts.pos ? ([opts.pos.pin1[0] + opts.pos.along[0] * Math.floor(i / 2) + opts.pos.across[0] * (i % 2), opts.pos.pin1[1] + opts.pos.along[1] * Math.floor(i / 2) + opts.pos.across[1] * (i % 2)].map((n) => Math.round(n * 1000) / 1000) as Vec2) : undefined;
    const at = { side, ...(pos ? { pos } : {}) };
    if (name === 'GND') return pin.gnd('GND', at);
    // A 5 V pin that can feed the board takes what its maker states, or no range where it states none.
    if (name === '5V') return opts.fedFrom5V === true ? { name: '5V', kind: 'power_in', ...at } : opts.fedFrom5V ? pin.vin('5V', opts.fedFrom5V[0], opts.fedFrom5V[1], at) : pin.vout('5V', 5, at);
    if (name === '3V3') return pin.vout('3V3', 3.3, at);
    return pin.io(name, undefined, functions, at);
  });
}

/** A module's supply input and ground: the contacts its carrier feeds it through, as one logical pin each. */
export function moduleSupply(name: string, vmin: number, vmax: number): PinDef[] {
  return pins([pin.vin(name, vmin, vmax, { side: 'left' }), pin.gnd('GND', { side: 'left' })]);
}

/** A kit's supply input: its DC jack or USB-C, as one pin, and ground. */
export function kitSupply(name: string, vmin: number, vmax: number): PinSeed[] {
  return [pin.vin(name, vmin, vmax, { side: 'left' }), pin.gnd('GND', { side: 'left' })];
}

/** A kit drawn as its envelope: a carrier board on feet, the module on it under a heat sink with a fan. */
export function kitEnvelope(o: { w: number; d: number; h: number; board?: [number, number]; sink?: [number, number]; color?: string }): Primitive[] {
  const [bw, bd] = o.board ?? [o.w, o.d];
  const [sw, sd] = o.sink ?? [Math.min(bw, bd) * 0.8, Math.min(bw, bd) * 0.8];
  const boardZ = Math.min(8, o.h * 0.2);
  const sinkH = Math.max(4, o.h - boardZ - 1.6 - 6);
  return [
    box([bw, bd, 1.6], [0, 0, boardZ + 0.8], o.color ?? COLOR.pcbGreen, 'pcb'),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => cyl(3, boardZ, [sx * (bw / 2 - 5), sy * (bd / 2 - 5), boardZ / 2], COLOR.black, 'rubber')),
    box([sw, sd, 6], [0, 0, boardZ + 1.6 + 3], COLOR.pcbBlack, 'pcb'),
    box([sw, sd, sinkH], [0, 0, boardZ + 1.6 + 6 + sinkH / 2], COLOR.darkSteel, 'metal'),
    cyl(Math.min(sw, sd) * 0.35, 2, [0, 0, boardZ + 1.6 + 6 + sinkH + 1], COLOR.black, 'plastic'),
  ];
}

/** A module drawn as its envelope: its board, and the thermal transfer plate over it to the height its maker states. */
export function moduleEnvelope(w: number, d: number, h: number): Primitive[] {
  return [
    box([w, d, 1.2], [0, 0, 0.6], COLOR.pcbGreen, 'pcb'),
    box([w, d, h - 1.2], [0, 0, 1.2 + (h - 1.2) / 2], COLOR.darkSteel, 'metal'),
  ];
}

/** Four mounting holes on a rectangle of centres, in the frame of a module drawn centred. */
export function holes(spacing: [number, number], diameter: number, z = 0, note?: string): MechPort[] {
  const [x, y] = [spacing[0] / 2, spacing[1] / 2];
  return [[-x, -y], [x, -y], [x, y], [-x, y]].map(([px, py], i) => ({ id: `hole${i + 1}`, kind: 'hole', position: [px, py, z], axis: [0, 0, -1], diameter, ...(note ? { note } : {}) }));
}

/** The underside a kit stands on, or a module sits by. */
export const UNDERSIDE: MechPort = { id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Underside' };
