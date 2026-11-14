import { electricalRole } from './electricalRole';
import type { ModuleDef, PinDef } from './types';
import type { SymbolGraphicData, SymbolPrimitive, SymbolSide } from './symbols';

export interface DeviceSymbol extends SymbolGraphicData {
  device: 'actuator' | 'battery';
  caption: string;
  body: { x0: number; y0: number; x1: number; y1: number };
}

const line = (x1: number, y1: number, x2: number, y2: number): SymbolPrimitive => ({ type: 'line', x1, y1, x2, y2, strokeWidth: 1.6 });
const source = (libraryId: string, file: string): SymbolGraphicData['source'] => ({
  libraryId, url: `https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/${file}.kicad_sym`,
  author: 'KiCad Library Team', license: 'CC-BY-SA-4.0 WITH KiCad-libraries-exception',
  licenseUrl: 'https://www.kicad.org/libraries/license/',
  sourceSha256: file === 'Motor' ? 'd28e1abade74d4109f316c58db1a5cbac63abd48681a0c66766820f63739dea3' : 'beff265799f83e87b41fde2d56a384e48c191e66bfbb3b06e404501cfd3fc149',
  modifications: 'Adapted from the installed KiCad 10.0 library. Motor_DC circle/M and battery long/short plates are scaled and simplified; PWM/step marks are added. External terminals use actual module IDs, not library connector numbers. No internal device circuitry is inferred.',
});

function motor(cx: number, cy: number): SymbolPrimitive[] {
  return [
    { type: 'circle', cx, cy, radius: 28, strokeWidth: 1.6, fill: 'background' },
    line(cx - 10, cy + 9, cx - 10, cy - 9), line(cx - 10, cy - 9, cx, cy + 3),
    line(cx, cy + 3, cx + 10, cy - 9), line(cx + 10, cy - 9, cx + 10, cy + 9),
  ];
}

function battery(cx: number, cy: number): SymbolPrimitive[] {
  return [line(cx - 20, cy - 10, cx + 20, cy - 10), line(cx - 11, cy - 3, cx + 11, cy - 3),
    line(cx - 20, cy + 7, cx + 20, cy + 7), line(cx - 11, cy + 14, cx + 11, cy + 14),
    line(cx + 28, cy - 23, cx + 28, cy - 13), line(cx + 23, cy - 18, cx + 33, cy - 18)];
}

/** Device glyphs never assign connector numbers or guess winding/encoder/auxiliary connections. */
export function deviceSymbol(def: ModuleDef): DeviceSymbol | undefined {
  const role = electricalRole(def);
  if ((role !== 'actuator' && role !== 'battery') || !def.pins?.length) return undefined;
  const actual = def.pins;
  const positive = actual.filter((pin) => pin.kind === 'power_out');
  const negative = actual.filter((pin) => pin.kind === 'ground');
  const dc = role === 'actuator' && actual.length === 2 && actual.every((pin) => pin.kind === 'passive');
  const polarized = role === 'battery' && actual.length === 2 && positive.length === 1 && negative.length === 1;
  const servo = actual.length === 3 && actual.some((pin) => pin.kind === 'ground') && actual.some((pin) => pin.kind === 'power_in') && actual.some((pin) => pin.functions?.includes('PWM'));
  const stepper = typeof def.specs.step_angle_deg === 'number';
  const bldc = typeof def.specs.kv_rpm_per_V === 'number' && actual.length === 3 && actual.every((pin) => pin.kind === 'passive');
  const encoder = typeof def.specs.encoder_ppr === 'number';
  const caption = role === 'battery' ? def.subcategory ?? 'Battery' : servo ? 'PWM servo' : stepper ? `Stepper · ${actual.length} terminals` : bldc ? 'BLDC · three phase' : encoder ? 'DC motor + encoder' : dc ? 'DC motor' : def.subcategory ?? 'Actuator';
  const provenance = source(role === 'battery' ? 'Device:Battery' : 'Motor:Motor_DC', role === 'battery' ? 'Device' : 'Motor');
  if (dc || polarized) {
    // A battery's positive terminal follows its electrical role even when its array is reversed.
    const ordered = polarized ? [positive[0], negative[0]] : actual;
    const pins: DeviceSymbol['pins'] = [{ pinId: ordered[0].id, x: 40, y: 0, side: 'top' }, { pinId: ordered[1].id, x: 40, y: 100, side: 'bottom' }];
    const primitives = role === 'battery' ? [line(40, 0, 40, 40), ...battery(40, 50), line(40, 64, 40, 100)] : [line(40, 0, 40, 22), ...motor(40, 50), line(40, 78, 40, 100)];
    return { device: role, caption, width: 80, height: 100, pins, primitives, source: provenance, body: { x0: 10, y0: 20, x1: 74, y1: 80 } };
  }
  const split = actual.length > 3;
  const left = split ? actual.slice(0, Math.ceil(actual.length / 2)) : actual;
  const right = split ? actual.slice(left.length) : [];
  const longest = Math.max(...actual.map((pin) => Math.max(pin.id.length, pin.name.length)), 1);
  const width = Math.max(200, Math.ceil((longest * 16.8 + 120) / 20) * 20);
  const height = Math.max(100, 40 + Math.max(left.length, right.length) * 20);
  const pins: { pinId: string; x: number; y: number; side: SymbolSide }[] = [];
  const primitives: SymbolPrimitive[] = role === 'battery' ? battery(width / 2, height / 2) : motor(width / 2, height / 2);
  const bank = (items: PinDef[], side: 'left' | 'right') => items.forEach((pin, i) => {
    const x = side === 'left' ? 0 : width, y = 40 + i * 20;
    pins.push({ pinId: pin.id, x, y, side });
    primitives.push(line(x, y, x + (side === 'left' ? 20 : -20), y));
  });
  bank(left, 'left'); bank(right, 'right');
  // These marks identify the control style; they are not connected internal windings or electronics.
  if (servo || stepper) primitives.push(line(width / 2 - 12, height / 2 + 16, width / 2 - 4, height / 2 + 16), line(width / 2 - 4, height / 2 + 16, width / 2 - 4, height / 2 + 11), line(width / 2 - 4, height / 2 + 11, width / 2 + 4, height / 2 + 11), line(width / 2 + 4, height / 2 + 11, width / 2 + 4, height / 2 + 16), line(width / 2 + 4, height / 2 + 16, width / 2 + 12, height / 2 + 16));
  return { device: role, caption, width, height, pins, primitives, source: provenance, body: { x0: 20, y0: 20, x1: width - 20, y1: height - 10 } };
}
