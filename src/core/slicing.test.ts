import { describe, expect, it } from 'vitest';
import { normalizeManufacturing } from './making';
import { normalizePrint, onBed, printText, stlOnBed, toBed } from './printing';
import { appConfig, coreOf, durationText, filamentFor, flatPreset, genericConfig, matchModel, normalizeSlicerSetup, parseDuration, presetNames, progressOf, setAddonSlicers, sliceOptions, sliceSummary, slicerName, slicerSpec, slicerSpecs, bedPlates, suggestFilament, twoCompensation, twoCompensationText, vendorOf, xyCompensation, xyCompensationText } from './slicing';
import type { PrintDown } from './types';
import { fitOf, normalizeMachine } from './workshop';

/** A printed part's settings as numbers, the part turned onto the bed, and the words to and from the slicer (brief 174). */

describe('print settings', () => {
  it('keeps what is said and refuses what is not a setting', () => {
    expect(normalizePrint({ down: '+z', layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'none', brim_mm: 0 })).toEqual({ down: '+z', layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'none', brim_mm: 0 });
    expect(normalizePrint({ walls: 3, infill: null })).toEqual({ walls: 3 });
    expect(() => normalizePrint({ down: 'top' })).toThrow(/one of -z, \+z, -x, \+x, -y, \+y/);
    expect(() => normalizePrint({ infill: 40 })).toThrow(/from 0 to 1/);
    expect(() => normalizePrint({ walls: 2.5 })).toThrow(/whole number/);
    expect(() => normalizePrint({ layers: 0.2 })).toThrow(/does not take "layers"/);
    expect(printText({ down: '-y', layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'everywhere' })).toBe('on its −Y face · 0.2 mm layers · 4 walls · 40 % gyroid infill · supports everywhere');
  });

  it('belongs to a printed part only', () => {
    expect(normalizeManufacturing({ process: '3d-print', print: { down: '-z' } }).print).toEqual({ down: '-z' });
    expect(normalizeManufacturing({ process: '3d-print', print: {} }).print).toBeUndefined();
    expect(() => normalizeManufacturing({ process: 'cnc', print: { down: '-z' } })).toThrow(/settings of a 3D print/);
  });

  it('turns a part so that the face it names points down, keeping it a right-handed copy', () => {
    const axis: Record<string, number[]> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    for (const down of ['-z', '+z', '-x', '+x', '-y', '+y'] as PrintDown[]) {
      const face = axis[down[1]].map((n) => n * (down[0] === '-' ? -1 : 1));
      expect(toBed(face, down).map((n) => n + 0), down).toEqual([0, 0, -1]);
      // The turned axes are still a right-handed frame: x × y = z.
      const [x, y, z] = [toBed([1, 0, 0], down), toBed([0, 1, 0], down), toBed([0, 0, 1], down)];
      const cross = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      expect(cross.map((n) => n + 0), down).toEqual(z.map((n) => n + 0));
    }
    expect(onBed([66, 39.5, 72.5], '+y')).toEqual([66, 72.5, 39.5]);
    expect(onBed([31, 32.5, 143], '-x')).toEqual([32.5, 143, 31]);
    expect(onBed([10, 20, 30])).toEqual([10, 20, 30]);
  });

  it('lays a binary STL on the bed: turned, set down on z = 0, its middle over the origin', () => {
    // One triangle of a part whose −X face is to lie on the bed.
    const stl = new Uint8Array(84 + 50);
    const view = new DataView(stl.buffer);
    view.setUint32(80, 1, true);
    const put = (slot: number, p: number[]) => p.forEach((n, i) => view.setFloat32(84 + slot * 12 + i * 4, n, true));
    put(0, [-1, 0, 0]);
    put(1, [5, 0, 0]);
    put(2, [5, 10, 0]);
    put(3, [5, 0, 30]);
    const out = new DataView(stlOnBed(stl, '-x').buffer);
    const get = (slot: number) => [0, 1, 2].map((i) => out.getFloat32(84 + slot * 12 + i * 4, true) + 0);
    expect(get(0)).toEqual([0, 0, -1]);
    // Its 30 mm along Z now lie along X, centred; its X face is on the bed.
    expect(get(1)).toEqual([15, -5, 0]);
    expect(get(2)).toEqual([15, 5, 0]);
    expect(get(3)).toEqual([-15, -5, 0]);
    // The bytes given are not touched.
    expect(view.getFloat32(84 + 12, true)).toBe(5);
    expect(() => stlOnBed(new Uint8Array(40))).toThrow(/Not a binary STL/);
    expect(() => stlOnBed(stl.slice(0, 100))).toThrow(/Not a binary STL/);
  });

  it('holds a printed part to the face it is printed on', () => {
    const printer = normalizeMachine({ name: 'MK4', kind: 'printer', size: [250, 210, 220] });
    // A plate 242 × 212 × 4: flat it is 2 mm too wide, and no face is said — it could stand.
    expect(fitOf([242, 212, 4], printer).fits).toBe('upright');
    // Said to lie flat, it does not fit; the sentence says that another way round would.
    const flat = fitOf([242, 212, 4], printer, '-z');
    expect(flat.fits).toBe('no');
    expect(flat.text).toMatch(/takes 242 × 212 mm of the bed and stands 4 mm high.*It fits another way round/);
    expect(fitOf([240, 200, 4], printer, '+z').fits).toBe('yes');
    // Standing on its long edge it is too tall.
    expect(fitOf([240, 4, 230], printer, '-z').fits).toBe('no');
    expect(fitOf([240, 4, 230], printer, '-y').fits).toBe('no');
    expect(fitOf([200, 4, 230], printer, '-y').fits).toBe('yes');
  });
});

describe('a printer and its slicer profiles', () => {
  const setup = { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', printer: 'Original Prusa MK4S 0.4 nozzle', print: '0.20mm STRUCTURAL @MK4S 0.4', filaments: { PETG: 'Generic PETG @MK4S' } };

  it('is kept with the printer, and only with a printer', () => {
    const printer = normalizeMachine({ name: 'MK4S', kind: 'printer', size: [250, 210, 220], slicer: setup });
    expect(printer.slicer).toEqual(setup);
    expect(filamentFor(printer.slicer!, 'petg')).toBe('Generic PETG @MK4S');
    expect(filamentFor(printer.slicer!, 'TPU')).toBeUndefined();
    // A field left out stays; null takes the setup away.
    expect(normalizeMachine({ note: 'x' }, printer).slicer).toEqual(setup);
    expect(normalizeMachine({ slicer: null }, printer).slicer).toBeUndefined();
    expect(() => normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], slicer: setup })).toThrow(/belongs to a 3D printer/);
    expect(() => normalizeSlicerSetup({ ...setup, vendor: '../x' })).toThrow(/vendor bundle/);
    expect(() => normalizeSlicerSetup({ ...setup, print: 'a\nb' })).toThrow(/print profile/);
    expect(() => normalizeSlicerSetup({ ...setup, filaments: { PETG: '' } })).toThrow(/"PETG" needs the name/);
    expect(appConfig(setup)).toBe('[vendor:PrusaResearch]\nmodel:MK4S = "0.4"\n');
  });

  it('reads the printers of a vendor bundle, and leaves resin printers out', () => {
    const ini = ['# Prusa', '[vendor]', 'name = Prusa Research', '', '[printer_model:COREONE]', 'name = Prusa CORE One && CORE One+', 'variants = HF0.4; 0.4; 0.6', 'technology = FFF', '', '[printer_model:SL1]', 'name = Original Prusa SL1', 'variants = default', 'technology = SLA', '', '[printer_model:MINI]', 'name = Original Prusa MINI', 'variants = 0.4', '', '[print:*common*]', 'layer_height = 0.2'].join('\r\n');
    expect(vendorOf('PrusaResearch', ini)).toEqual({
      id: 'PrusaResearch',
      name: 'Prusa Research',
      models: [
        { id: 'COREONE', name: 'Prusa CORE One & CORE One+', variants: ['HF0.4', '0.4', '0.6'] },
        { id: 'MINI', name: 'Original Prusa MINI', variants: ['0.4'] },
      ],
    });
  });
});

describe('a printer PrusaSlicer has no profile of', () => {
  const bundle = ['[vendor]', 'name = Templates', '[filament:*common*]', 'cooling = 1', 'filament_diameter = 1.75', 'compatible_printers_condition = printer_notes!~/.*X.*/', '[filament:*PET*]', 'inherits = *common*', 'temperature = 240', 'bed_temperature = 90', 'filament_type = PETG', '[filament:Generic PETG]', 'inherits = *PET*', 'filament_vendor = Generic', 'filament_density = 1.27', '[filament:Loop]', 'inherits = Loop', 'temperature = 1', '[print:0.2mm]', 'layer_height = 0.2'].join('\n');

  it('reads a filament template with everything it inherits, as plain settings', () => {
    expect(presetNames(bundle, 'filament')).toEqual(['Generic PETG', 'Loop']);
    expect(flatPreset(bundle, 'filament', 'Generic PETG')).toEqual({ cooling: '1', filament_diameter: '1.75', temperature: '240', bed_temperature: '90', filament_type: 'PETG', filament_vendor: 'Generic', filament_density: '1.27' });
    expect(flatPreset(bundle, 'filament', 'Generic PLA')).toBeUndefined();
    // A preset that names itself as its parent does not go round for ever.
    expect(flatPreset(bundle, 'filament', 'Loop')).toEqual({ temperature: '1' });
    expect(suggestFilament('Nylon PA12', ['Generic PETG', 'Fiberlogy PA12'])).toBe('Fiberlogy PA12');
  });

  it('makes a generic profile from the machine\'s own numbers: its bed, its nozzle, its firmware', () => {
    const config = genericConfig({ name: 'My printer', size: [300, 300, 400], nozzle_mm: 0.6, firmware: 'klipper', start_gcode: 'START_PRINT\nG28' }, { temperature: '240', filament_type: 'PETG' });
    const lines = config.split('\n');
    expect(lines).toContain('bed_shape = 0x0,300x0,300x300,0x300');
    expect(lines).toContain('max_print_height = 400');
    expect(lines).toContain('nozzle_diameter = 0.6');
    expect(lines).toContain('gcode_flavor = klipper');
    // Layers half the nozzle high; G-code of several lines is one value.
    expect(lines).toContain('layer_height = 0.3');
    expect(lines).toContain('start_gcode = START_PRINT\\nG28');
    expect(lines).toContain('temperature = 240');
    expect(lines.find((l) => l.startsWith('end_gcode'))).toMatch(/M104 S0.*M140 S0.*M84/);
    // Marlin and a 0.4 mm nozzle when nothing is said.
    const plain = genericConfig({ name: 'P', size: [220, 220, 250] }, {}).split('\n');
    expect(plain).toContain('gcode_flavor = marlin2');
    expect(plain).toContain('layer_height = 0.2');
    expect(plain.some((l) => l.startsWith('start_gcode'))).toBe(false);
    // Its maker's profiles are looked for by its name: the longest model name its own holds, in the variant of its nozzle.
    const vendors = [{ id: 'PrusaResearch', name: 'Prusa Research', models: [{ id: 'MK4', name: 'Original Prusa MK4', variants: ['0.4', '0.6'] }, { id: 'MK4S', name: 'Original Prusa MK4S', variants: ['0.4'] }] }, { id: 'Creality', name: 'Creality', models: [{ id: 'ENDER3', name: 'Creality Ender-3', variants: ['0.4'] }] }];
    expect(matchModel({ name: 'Bench printer', model: 'Original Prusa MK4S' }, vendors)).toEqual({ vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4' });
    expect(matchModel({ name: 'Original Prusa MK4', nozzle_mm: 0.6 }, vendors)).toEqual({ vendor: 'PrusaResearch', model: 'MK4', variant: '0.6' });
    expect(matchModel({ name: 'creality ender 3' }, vendors)).toEqual({ vendor: 'Creality', model: 'ENDER3', variant: '0.4' });
    // A nozzle its profiles do not have, or a name that is nobody's: nothing.
    expect(matchModel({ name: 'Original Prusa MK4S', nozzle_mm: 0.8 }, vendors)).toBeUndefined();
    expect(matchModel({ name: 'My printer' }, vendors)).toBeUndefined();
    // A printer says its firmware, and only a printer.
    expect(normalizeMachine({ name: 'Ender', kind: 'printer', size: [220, 220, 250], firmware: 'klipper' }).firmware).toBe('klipper');
    expect(() => normalizeMachine({ name: 'Ender', kind: 'printer', size: [220, 220, 250], firmware: 'grbl' })).toThrow(/one of marlin, klipper, reprapfirmware/);
    expect(() => normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], firmware: 'marlin' })).toThrow(/3D printer/);
  });
});

describe('what the slicer is told and what it says back', () => {
  it('lays a part\'s own settings over the profiles, and nothing it does not say', () => {
    expect(sliceOptions(undefined)).toEqual([]);
    expect(sliceOptions({ down: '+y', layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'everywhere', brim_mm: 3 }, -0.05)).toEqual([
      '--layer-height', '0.2', '--perimeters', '4', '--fill-density', '40%', '--fill-pattern', 'gyroid',
      '--support-material', '--support-material-auto', '--no-support-material-buildplate-only', '--brim-width', '3', '--xy-size-compensation', '-0.05',
    ]);
    expect(sliceOptions({ supports: 'none' })).toEqual(['--no-support-material']);
    // Solid: straight lines, whatever pattern was asked for — PrusaSlicer refuses gyroid at 100 %.
    expect(sliceOptions({ infill: 1, pattern: 'gyroid' })).toEqual(['--fill-density', '100%', '--fill-pattern', 'rectilinear']);
    expect(sliceOptions({ infill: 1 })).toEqual(['--fill-density', '100%', '--fill-pattern', 'rectilinear']);
    expect(sliceOptions({ supports: 'bed' })).toEqual(['--support-material', '--support-material-auto', '--support-material-buildplate-only']);
  });

  it('turns a calibration into the one number PrusaSlicer has, and says what stays off', () => {
    // Holes 0.15 small, outsides 0.05 large: one number cannot mend both — it leaves 0.05 on each.
    const both = xyCompensation({ hole_mm: 0.15, outside_mm: -0.05 });
    expect(both).toEqual({ xy_mm: -0.05, holesLeft_mm: 0.05, outsidesLeft_mm: 0.05 });
    expect(xyCompensationText(both)).toBe('XY size compensation -0.05 mm — PrusaSlicer has one number for holes and outsides: holes still come out about 0.05 mm small, outsides still come out about 0.05 mm small');
    // Holes small by as much as outsides are large: plain over-extrusion, which one number mends.
    expect(xyCompensation({ hole_mm: 0.1, outside_mm: -0.1 })).toEqual({ xy_mm: -0.05, holesLeft_mm: 0, outsidesLeft_mm: 0 });
    expect(xyCompensationText(xyCompensation({ hole_mm: 0.1, outside_mm: -0.1 }))).toBe('XY size compensation -0.05 mm');
    // Only holes measured: they are made right, and the sentence says what that does to the rest.
    const holes = xyCompensation({ hole_mm: 0.2 });
    expect(holes).toEqual({ xy_mm: -0.1, holesLeft_mm: 0 });
    expect(xyCompensationText(holes)).toMatch(/outside sizes move by the same amount and were not measured/);
    expect(xyCompensation({})).toEqual({ xy_mm: 0 });
    // To a hundredth: 0.16 small and 0.05 large would ask for −0.0525.
    expect(xyCompensation({ hole_mm: 0.16, outside_mm: -0.05 })).toEqual({ xy_mm: -0.05, holesLeft_mm: 0.06, outsidesLeft_mm: 0.05 });
    expect(suggestFilament('PETG', ['Prusament PETG @MK4S', 'Generic PETG @MK4S', 'Generic PLA @MK4S'])).toBe('Generic PETG @MK4S');
    expect(suggestFilament('TPU', ['AmazonBasics TPU @MK4S', 'Generic FLEX @MK4S'])).toBe('Generic FLEX @MK4S');
    expect(suggestFilament('Nylon PA12', ['Generic PETG @MK4S'])).toBeUndefined();
  });

  it('reads how far the slicer is, and what the sliced file says of the job', () => {
    expect(progressOf('45 => Making infill')).toEqual({ share: 0.45, text: 'Making infill' });
    expect(progressOf('90 => Exporting G-code to C:\\x\\part.gcode')).toEqual({ share: 0.9, text: 'Exporting G-code' });
    expect(progressOf('Slicing result exported to x')).toBeUndefined();
    expect(parseDuration('13m 10s')).toBe(790);
    expect(parseDuration('1d 2h 3m 4s')).toBe(93784);
    expect(parseDuration('soon')).toBeUndefined();
    expect(durationText(790)).toBe('13 min');
    expect(durationText(7980)).toBe('2 h 13 min');
    expect(durationText(100000)).toBe('1 d 3 h');
    const tail = ['G1 X1', '; filament used [mm] = 1089.82', '; filament used [cm3] = 2.62', '; filament used [g] = 3.33', '; total filament used [g] = 3.33', '; estimated printing time (normal mode) = 13m 10s', '; estimated printing time (silent mode) = 14m 41s', '; layer_height = 0.15'].join('\n');
    expect(sliceSummary(tail)).toEqual({ time_s: 790, filament_mm: 1089.82, filament_cm3: 2.62, filament_g: 3.33 });
    // A profile without a filament density writes no grams.
    expect(sliceSummary('; filament used [mm] = 10.5\n; total filament used [g] = 0.00\n')).toEqual({ filament_mm: 10.5 });
  });
});

describe('a slicer an add-on brings', () => {
  const second = { id: 'orcaslicer', name: 'OrcaSlicer', what: 'A second slicer.', compensation: 'two' as const, plates: [{ name: 'Textured PEI Plate', is: 'rough' }, { name: 'Cool Plate', is: 'smooth' }], example: { vendor: 'BBL', model: 'Bambu Lab P1S' } };

  it("is in effect once its add-on is added: named, described, with its plates — and PrusaSlicer is always there", () => {
    setAddonSlicers([]);
    expect(slicerSpecs().map((spec) => spec.id)).toEqual(['prusaslicer']);
    expect(slicerSpec('orcaslicer')).toBeUndefined();
    // A slicer that is not in effect is called by its id; no plates are named.
    expect(slicerName('orcaslicer')).toBe('orcaslicer');
    expect(bedPlates()).toEqual([]);
    // An add-on cannot take PrusaSlicer's place, and a slicer is listed once.
    setAddonSlicers([second, { ...second, name: 'Again' }, { ...second, id: 'prusaslicer', name: 'Not it' }]);
    expect(slicerSpecs().map((spec) => spec.name)).toEqual(['PrusaSlicer', 'OrcaSlicer']);
    expect(slicerName('orcaslicer')).toBe('OrcaSlicer');
    expect(slicerName(undefined)).toBe('PrusaSlicer');
    expect(slicerSpec('orcaslicer')?.compensation).toBe('two');
    expect(bedPlates().map((plate) => plate.name)).toEqual(['Textured PEI Plate', 'Cool Plate']);
    setAddonSlicers([]);
  });

  it("is named by a printer's profiles, and a setup that names no slicer is PrusaSlicer's as before", () => {
    const prusa = { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', printer: 'Original Prusa MK4S 0.4 nozzle', print: '0.20mm SPEED @MK4S 0.4', filaments: {} };
    expect(normalizeSlicerSetup(prusa)).toEqual(prusa);
    expect(normalizeSlicerSetup({ ...prusa, core: 'prusaslicer' })).toEqual(prusa);
    expect(coreOf(normalizeSlicerSetup(prusa))).toBe('prusaslicer');
    expect(coreOf(undefined)).toBe('prusaslicer');
    // Another slicer names a printer model as people write it — and its profiles are kept whether or not its add-on
    // is added on this computer: a workshop does not lose a printer's setup with an add-on.
    const orca = { core: 'orcaslicer', vendor: 'BBL', model: 'Bambu Lab P1S', variant: '0.4', printer: 'Bambu Lab P1S 0.4 nozzle', print: '0.20mm Standard @BBL X1C', filaments: { PETG: 'Generic PETG' } };
    expect(normalizeSlicerSetup(orca)).toEqual(orca);
    expect(coreOf(normalizeSlicerSetup(orca))).toBe('orcaslicer');
    expect(normalizeSlicerSetup({ ...orca, model: 'Creality K1 (0.4 nozzle)' }).model).toBe('Creality K1 (0.4 nozzle)');
    // What is no id of a slicer at all is refused.
    expect(() => normalizeSlicerSetup({ ...orca, core: 'Orca Slicer!' })).toThrow(/slicer.core is the id of a slicer: prusaslicer/);
    // PrusaSlicer's model ids stay plain words.
    expect(() => normalizeSlicerSetup({ ...prusa, model: 'Creality K1 (0.4 nozzle)' })).toThrow(/slicer.model/);
  });

  it('with a number for holes and one for outsides meets a calibration in full: each half of what is off', () => {
    // Holes 0.16 mm small, outsides 0.06 mm large: holes opened by 0.08 a side, outsides moved in by 0.03.
    expect(twoCompensation({ hole_mm: 0.16, outside_mm: -0.06 })).toEqual({ hole_mm: 0.08, contour_mm: -0.03 });
    expect(twoCompensation({ hole_mm: 0.2 })).toEqual({ hole_mm: 0.1 });
    expect(twoCompensation({})).toEqual({});
    expect(twoCompensationText({ hole_mm: 0.08, contour_mm: -0.03 }, 'OrcaSlicer')).toBe('X-Y hole compensation +0.08 mm, X-Y contour compensation -0.03 mm — OrcaSlicer has a number for each, so both are met');
    expect(twoCompensationText({})).toBe('nothing to compensate');
    // PrusaSlicer, with the same calibration, is left with an error on each.
    expect(xyCompensation({ hole_mm: 0.16, outside_mm: -0.05 })).toMatchObject({ holesLeft_mm: expect.any(Number), outsidesLeft_mm: expect.any(Number) });
  });

  it('reads what its G-code says of the job: the time at the beginning for a Bambu Lab printer, at the end for the others', () => {
    const bambu = ['; HEADER_BLOCK_START', '; generated by OrcaSlicer 2.5.1 on 2026-11-19 at 15:35:09', '; model printing time: 28m 53s; total estimated time: 35m 11s', '; estimated first layer printing time (normal mode) = 2s', '; total layer number: 190', '; HEADER_BLOCK_END', '', '; filament used [mm] = 2451.79', '; filament used [cm3] = 5.90', '; filament used [g] = 7.43'].join('\n');
    expect(sliceSummary(bambu)).toEqual({ time_s: 35 * 60 + 11, filament_mm: 2451.79, filament_cm3: 5.9, filament_g: 7.43 });
    const other = ['; filament used [mm] = 1924.66', '; filament used [cm3] = 4.63', '; filament used [g] = 5.88', '; total filament used [g] = 5.88', '; estimated printing time (normal mode) = 47m 57s', '; estimated first layer printing time (normal mode) = 1m 5s'].join('\n');
    expect(sliceSummary(other)).toEqual({ time_s: 47 * 60 + 57, filament_mm: 1924.66, filament_cm3: 4.63, filament_g: 5.88 });
  });
});
