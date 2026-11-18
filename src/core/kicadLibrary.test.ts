import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kicadFootprint, kicadModule, kicadSymbol, matchesFilter, pinKind, pinName } from './kicadLibrary';
import { parseSx } from './kicadSexpr';
import { normalizeModule } from './project';
import { symbolLayout } from './schematic';

// KiCad's own libraries, as KiCad 10 installs them; the tests that read them are skipped where KiCad is not.
const SHARE = process.env.ROBOT_STUDIO_KICAD_SHARE ?? 'D:/Robot-Studio/.tools/kicad/share/kicad';
const have = existsSync(join(SHARE, 'symbols', 'Device.kicad_sym'));
const library = (name: string) => parseSx(readFileSync(join(SHARE, 'symbols', `${name}.kicad_sym`), 'utf8'));
const footprint = (lib: string, name: string) => kicadFootprint(parseSx(readFileSync(join(SHARE, 'footprints', `${lib}.pretty`, `${name}.kicad_mod`), 'utf8')), name);

describe('KiCad\'s libraries read into this project (brief 166, S3d)', () => {
  it('reads pin names, kinds and footprint filters as KiCad writes them', () => {
    expect(pinName('~{RESET}')).toBe('/RESET');
    expect(pinName('~')).toBe('');
    expect(pinKind('power_in', 'GND')).toBe('ground');
    expect(pinKind('power_in', 'VCC')).toBe('power_in');
    expect(pinKind('tri_state', 'D0')).toBe('io');
    expect(matchesFilter('SOIC-8_3.9x4.9mm_P1.27mm', ['SOIC*3.9x4.9mm*P1.27mm*', 'DIP*W7.62mm*'])).toBe(true);
    expect(matchesFilter('QFN-16', ['SOIC*'])).toBe(false);
  });

  it.skipIf(!have)('makes a dual op-amp one box of its three units, its derived symbol read through its parent, with a SOIC-8 footprint', () => {
    const symbol = kicadSymbol(library('Amplifier_Operational'), 'Amplifier_Operational', 'LM358');
    expect(symbol.units).toBe(3);
    expect(symbol.description).toMatch(/Dual Operational Amplifiers/);
    expect(symbol.pins.map((pin) => pin.number).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    const soic = footprint('Package_SO', 'SOIC-8_3.9x4.9mm_P1.27mm');
    expect(soic.mount).toBe('smd');
    expect(soic.footprint.pads).toHaveLength(8);
    expect(matchesFilter('SOIC-8_3.9x4.9mm_P1.27mm', symbol.filters)).toBe(true);
    const def = normalizeModule(kicadModule(symbol, soic), 'project');
    // Pin 1 is unit A's output, 7 unit B's; the supplies are the third unit's, with no letter of a channel.
    const pin = (id: string) => def.pins!.find((item) => item.id === id)!;
    expect(pin('1')).toMatchObject({ name: '1 A', kind: 'output', side: 'right' });
    expect(pin('2')).toMatchObject({ name: '- A', kind: 'input', side: 'left' });
    expect(pin('8')).toMatchObject({ name: 'V+', kind: 'power_in' });
    expect(pin('4')).toMatchObject({ name: 'V-', kind: 'power_in' }); // a negative rail, not always ground
    expect(def.footprint!.pads!.map((pad) => pad.pinId).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    // Pad 1 of a SOIC is at its top left, seen from above (+Y up).
    const pad1 = def.footprint!.pads!.find((pad) => pad.number === '1')!;
    expect(pad1.at[0]).toBeLessThan(0);
    expect(pad1.at[1]).toBeGreaterThan(0);
    expect(symbolLayout(def).pins).toHaveLength(8);
  });

  it.skipIf(!have)('draws Device:R as the studio\'s own resistor, and an MCU with its pins on the sides its drawing gives them', () => {
    const resistor = normalizeModule(kicadModule(kicadSymbol(library('Device'), 'Device', 'R')), 'project');
    expect(resistor.schematicSymbol).toEqual({ kind: 'resistor', value: 'R' });
    const mcu = kicadSymbol(library('MCU_Microchip_ATmega'), 'MCU_Microchip_ATmega', 'ATmega328P-A');
    expect(mcu.footprint).toBe('Package_QFP:TQFP-32_7x7mm_P0.8mm');
    const def = normalizeModule(kicadModule(mcu, footprint('Package_QFP', 'TQFP-32_7x7mm_P0.8mm')), 'project');
    expect(def.category).toBe('controller');
    const sides = new Set(def.pins!.map((pin) => pin.side));
    expect([...sides].sort()).toEqual(expect.arrayContaining(['left', 'right']));
    expect(def.pins!.some((pin) => pin.name === '/RESET' || pin.name.includes('RESET'))).toBe(true);
    expect(def.footprint!.pads).toHaveLength(32);
  });

  it.skipIf(!have)('turns a QFN\'s side pads a quarter, keeps its exposed pad, and refuses what it cannot draw', () => {
    const qfn = footprint('Package_DFN_QFN', 'QFN-16-1EP_3x3mm_P0.5mm_EP1.7x1.7mm');
    // Pads on the top and bottom rows are turned 90° in KiCad: their width and height are swapped here.
    const side = qfn.footprint.pads!.find((pad) => pad.number === '1')!, top = qfn.footprint.pads!.find((pad) => pad.number === '5')!;
    expect(side.size[0]).toBeGreaterThan(side.size[1]);
    expect(top.size[1]).toBeGreaterThan(top.size[0]);
    expect(qfn.footprint.pads!.some((pad) => pad.pinId === '17')).toBe(true);
    expect(() => kicadFootprint(parseSx('(footprint "X" (pad "1" smd custom (at 0 0) (size 1 1)))'), 'X')).toThrow(/custom, a shape/);
    expect(() => kicadFootprint(parseSx('(footprint "X" (pad "1" smd rect (at 0 0 45) (size 1 1)))'), 'X')).toThrow(/turned by 45/);
  });
});
