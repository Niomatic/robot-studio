import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands';
import { boundsSize, geometryBounds } from '../geometry';
import { isSmdPad, resolvedFootprint } from '../pcbFootprint';
import { createProject, makeLookup, normalizeModule } from '../project';
import { normalizeSchematicSymbol } from '../symbols';
import { FAMILIES, libraryFootprint } from './electrical';
import { isStandardId, parseStandardId, resistorBands, standardModule, standardPart, standardPicture, type StandardSpec } from './standard';
import { E_SERIES, formatValue, inSeries, nearestStandard, parseValue, valueCode } from './values';

/** One valid choice per package of the library: a usual value, and a voltage where one is asked for. */
function everyPart(): StandardSpec[] {
  const usual: Record<string, number> = { resistor: 10e3, capacitor: 10e-6, inductor: 10e-6 };
  return FAMILIES.flatMap((family) => family.technologies.flatMap((technology) => technology.packages.map((pkg): StandardSpec => {
    const value = Math.min(Math.max(usual[family.family], technology.values.min), technology.values.max);
    const voltages = technology.dielectrics?.[0].voltages ?? technology.voltages;
    return { family: family.family, package: pkg.id, value: technology.id === 'disc' ? 100e-12 : technology.id === 'mlcc' ? 100e-9 : value, ...(voltages ? { voltage: voltages[Math.min(3, voltages.length - 1)] } : {}) };
  })));
}

describe('standard values (IEC 60063) and how they are written', () => {
  it('reads what people and part numbers write', () => {
    expect(['10k', '4k7', '4.7k', '4.7 kΩ', '100n', '100nF', '2u2', '1µF', '10uH', '0R', 'R47', '47R', '1M', '1meg5', '470m', '100'].map(parseValue))
      .toEqual([1e4, 4700, 4700, 4700, 1e-7, 1e-7, 2.2e-6, 1e-6, 1e-5, 0, 0.47, 47, 1e6, 1.5e6, 0.47, 100]);
    expect(['', 'k', 'abc', '4k7k', '1.2.3'].map(parseValue)).toEqual([null, null, null, null, null]);
  });
  it('writes a value for people and, in lower case, for ids — and reads its own writing back', () => {
    expect([[4700, 'Ω'], [0.47, 'Ω'], [1.5e6, 'Ω'], [0, 'Ω'], [1e-7, 'F'], [2.2e-3, 'F'], [4.7e-6, 'H'], [1e-3, 'H']].map(([value, unit]) => [formatValue(value as number, unit as string), valueCode(value as number, unit as string)]))
      .toEqual([['4.7 kΩ', '4k7'], ['470 mΩ', '470m'], ['1.5 MΩ', '1meg5'], ['0 Ω', '0r'], ['100 nF', '100n'], ['2200 µF', '2200u'], ['4.7 µH', '4u7'], ['1 mH', '1m']]);
    for (const value of [1, 4.99e3, 9.76e5, 1e-12, 6.8e-5, 2.2e-2]) for (const unit of ['Ω', 'F', 'H']) expect(parseValue(valueCode(value, unit))).toBeCloseTo(value, 15);
  });
  it('knows the E-series and the nearest standard values', () => {
    expect(E_SERIES.E96).toHaveLength(96);
    expect([1.02, 4.99, 9.76].every((value) => E_SERIES.E96.includes(value))).toBe(true);
    expect(inSeries(4990, ['E96'])).toBe(true);
    expect(inSeries(4990, ['E24'])).toBe(false);
    expect(inSeries(4.7e-6, ['E6'])).toBe(true);
    expect(nearestStandard(5000, ['E24'])).toEqual([4700, 5100]);
    expect(nearestStandard(4700, ['E24'])).toEqual([4700]);
    expect(nearestStandard(9.5e-9, ['E6'])).toEqual([6.8e-9, 1e-8]);
  });
});

describe('the standard library of board components (brief 134)', () => {
  it('makes a sound module for every package: symbol, pins, sourced pads, a body and a picture', () => {
    const parts = everyPart();
    expect(parts.length).toBeGreaterThan(50);
    const ids = new Set<string>();
    for (const spec of parts) {
      const part = standardPart(spec), def = standardModule(part.id)!;
      expect(def, part.id).toBeDefined();
      expect(ids.has(def.id)).toBe(false);
      ids.add(def.id);
      // It survives the gate every module from outside goes through, unchanged in what matters.
      const copy = normalizeModule(JSON.parse(JSON.stringify(def)), 'builtin');
      expect(copy.footprint).toEqual(def.footprint);
      expect(normalizeSchematicSymbol(def.schematicSymbol, def.pins)).toEqual(def.schematicSymbol);
      const footprint = resolvedFootprint(def), library = libraryFootprint(part.pkg.footprint).footprint;
      expect(footprint.verified, part.id).toBe(true);
      expect(footprint.pads.map((pad) => [pad.number, pad.pinId])).toEqual([['1', '1'], ['2', '2']]);
      expect(footprint.pads.every((pad) => isSmdPad(pad) === (part.technology.mount === 'smd'))).toBe(true);
      expect(library.mount).toBe(part.technology.mount);
      // Pad 1 is towards −X, and the pads sit about the origin.
      expect(footprint.pads[0].at[0]).toBeLessThan(0);
      expect(footprint.pads[0].at[0] + footprint.pads[1].at[0]).toBeCloseTo(0, 6);
      expect(def.pins!.map((pin) => pin.pos)).toEqual(footprint.pads.map((pad) => pad.at));
      expect(def.pins!.map((pin) => pin.name)).toEqual(part.technology.polarized ? ['+', '−'] : ['1', '2']);
      expect(def.schematicSymbol!.kind === 'capacitor-polarized').toBe(part.technology.polarized && part.family.family === 'capacitor');
      // The body stands on the board, inside its courtyard (leads go through the board).
      const size = boundsSize(geometryBounds(def.geometry));
      const court = footprint.courtyard, reach = (axis: 0 | 1) => Math.max(...court.map((point) => point[axis])) - Math.min(...court.map((point) => point[axis]));
      expect(size[0], part.id).toBeLessThanOrEqual(reach(0) + 1.3);
      expect(size[1], part.id).toBeLessThanOrEqual(reach(1) + 0.05);
      expect(standardPicture(def.id)).toMatch(/^<svg [^>]*viewBox="0 0 120 90"/);
      expect(standardPicture(def.id)).not.toMatch(/NaN|undefined/);
    }
  });

  it('gives one part one id, and makes the same module from it every time', () => {
    for (const spec of everyPart()) {
      const part = standardPart(spec);
      expect(part.id).toMatch(/^std\.[rcl]\.[a-z0-9][a-z0-9._-]*$/);
      expect(parseStandardId(part.id)?.spec).toEqual(part.spec);
      expect(standardModule(part.id)).toBe(standardModule(part.id));
    }
    expect(standardPart({ family: 'resistor', package: '0603', value: 10e3 }).id).toBe('std.r.0603.10k.1pct');
    expect(standardPart({ family: 'resistor', package: 'axial-0207', value: 4700, tolerance: 5 }).id).toBe('std.r.axial-0207.4k7.5pct');
    expect(standardPart({ family: 'capacitor', package: '0603', value: 100e-9, voltage: 50 }).id).toBe('std.c.0603.100n.50v.x7r');
    expect(standardPart({ family: 'capacitor', package: '0402', value: 10e-12, voltage: 50, dielectric: 'NP0' }).id).toBe('std.c.0402.10p.50v.c0g');
    expect(standardPart({ family: 'capacitor', package: 'tant-b', value: 10e-6, voltage: 6.3, tolerance: 20 }).id).toBe('std.c.tant-b.10u.6v3.20pct');
    expect(standardPart({ family: 'capacitor', package: 'can-6.3x5.4', value: 100e-6, voltage: 25 }).id).toBe('std.c.can-6.3x5.4.100u.25v');
    expect(standardPart({ family: 'inductor', package: 'pwr-4x4', value: 4.7e-6 }).id).toBe('std.l.pwr-4x4.4u7');
    // Written another way, or naming what the library does not hold, it is not a part.
    for (const id of ['std.r.0603.10000r.1pct', 'std.r.0603.10k', 'std.r.9999.10k.1pct', 'std.c.0603.100n', 'std.x.0603.10k', 'passive.resistor.mrs25-220']) {
      expect(standardModule(id), id).toBeUndefined();
    }
    expect(isStandardId('std.r.0603.10k.1pct')).toBe(true);
  });

  it('says what is listed for a part, and what would be valid when a choice is not', () => {
    const resistor = standardModule('std.r.0603.10k.1pct')!;
    expect(resistor.name).toBe('10 kΩ ±1 % thick-film resistor · 0603 (1608 metric)');
    expect(resistor.specs).toMatchObject({ resistance_ohm: 10000, tolerance_pct: 1, power_W: 0.1, max_working_V: 75, package: '0603', mounting: 'surface-mount', footprint: 'Resistor_SMD:R_0603_1608Metric' });
    expect(resistor.footprint!.pads).toEqual([
      { number: '1', pinId: '1', at: [-0.825, 0], size: [0.8, 0.95], drill: 0, shape: 'rect', corner: 0.25 },
      { number: '2', pinId: '2', at: [0.825, 0], size: [0.8, 0.95], drill: 0, shape: 'rect', corner: 0.25 },
    ]);
    const tantalum = standardModule('std.c.tant-b.10u.16v')!;
    expect(tantalum.name).toBe('10 µF 16 V tantalum capacitor · Case B (EIA 3528-21)');
    expect(tantalum.schematicSymbol).toEqual({ kind: 'capacitor-polarized', value: '10 µF · 16 V · case B' });
    expect(tantalum.specs).toMatchObject({ capacitance_uF: 10, rated_voltage_V: 16, tolerance_pct: 10, capacitor_type: 'tantalum', polarity: 'polarized', positive_pin: '1' });
    expect(tantalum.footprint!.assembly![0]).toContain('positive end');
    const can = standardModule('std.c.radial-d8.100u.35v')!;
    expect(can.specs.capacitor_type).toBe('elec-radial');
    expect(can.footprint!.pads!.map((pad) => pad.drill)).toEqual([0.8, 0.8]);
    expect(standardModule('std.r.0603.0r.1pct')!.name).toBe('0 Ω jumper · 0603');

    const fails = (spec: StandardSpec) => { try { standardPart(spec); } catch (error) { return (error as Error).message; } return ''; };
    expect(fails({ family: 'resistor', package: '0603', value: 5000 })).toContain('nearest are 4.99 kΩ and 5.1 kΩ');
    expect(fails({ family: 'resistor', package: '0603', value: 4990, tolerance: 5 })).toContain('not a standard value (E24)');
    expect(fails({ family: 'resistor', package: 'sot-23', value: 1e3 })).toContain('Packages: 0402, 0603');
    expect(fails({ family: 'capacitor', package: '0603', value: 1e-7 })).toContain('needs its rated voltage');
    expect(fails({ family: 'capacitor', package: '0603', value: 1e-7, voltage: 100, dielectric: 'x5r' })).toContain('X5R ceramic chip capacitor comes in 4, 6.3, 10, 16, 25, 50 V');
    expect(fails({ family: 'capacitor', package: 'tant-a', value: 1e-6, voltage: 16, dielectric: 'x7r' })).toContain('Only a ceramic chip capacitor has a dielectric');
    expect(fails({ family: 'inductor', package: '0603', value: 1e-5, voltage: 5 })).toContain('not chosen by a rated voltage');
    expect(fails({ family: 'resistor', package: 'axial-0207', value: 0 })).toContain('needs a value');
  });

  it('colours a leaded resistor by its value', () => {
    const [yellow, violet, red, gold] = resistorBands(4700, 5);
    expect(resistorBands(47, 5).slice(0, 2)).toEqual([yellow, violet]);
    expect(resistorBands(4.7, 5)[2]).toBe(gold);
    expect(resistorBands(2200, 5)).toEqual([red, red, red, gold]);
    expect(resistorBands(10e3, 1)).toHaveLength(5);
    expect(standardPicture('std.r.0603.10k.1pct')).toContain('>1002<');
    expect(standardPicture('std.r.0805.4r7.5pct')).toContain('>4R7<');
    expect(standardPicture('std.c.tant-b.10u.16v')).toContain('>10µ 16V<');
  });

  it('is found by every lookup without being listed, and is placed like any part', () => {
    const lookup = makeLookup(createProject(), () => undefined);
    expect(lookup('std.c.0603.100n.50v.x7r')?.name).toBe('100 nF 50 V X7R ceramic capacitor · 0603 (1608 metric)');
    expect(lookup('std.c.0603.100n.50v.q9z')).toBeUndefined();
    const { project, result } = applyCommand(createProject(), { type: 'part.add', moduleId: 'std.l.0805.10u', boardId: 'PCB1' }, () => undefined);
    expect(result.id).toBe('L1');
    expect(project.parts[0]).toMatchObject({ id: 'L1', moduleId: 'std.l.0805.10u' });
    expect(() => applyCommand(createProject(), { type: 'part.add', moduleId: 'std.l.0805.11u' }, () => undefined)).toThrow();
  });
});

describe('the standard parts\' marking (brief 168)', () => {
  it('prints on the silkscreen what KiCad\'s library prints: an outline for every package but KiCad\'s own bare 0402 inductor, and polarity on every polarised one', () => {
    for (const family of FAMILIES) for (const technology of family.technologies) for (const pkg of technology.packages) {
      const { name, footprint } = libraryFootprint(pkg.footprint);
      // KiCad leaves L_0402_1005Metric without silkscreen: its lines would stand on the pads.
      if (name === 'L_0402_1005Metric') { expect(footprint.silk).toEqual([]); continue; }
      expect(footprint.silk.length, name).toBeGreaterThan(0);
      // A polarised part says which pin is +: its marking is not the same seen from the other end, as a plain outline is.
      if (technology.polarized) {
        const key = ([x, y]: number[]) => `${Math.round(x * 100)},${Math.round(y * 100)}`, points = new Set(footprint.silk.flat().map(key));
        expect(footprint.silk.flat().some(([x, y]) => !points.has(key([-x, y]))), name).toBe(true);
      }
    }
  });
});
