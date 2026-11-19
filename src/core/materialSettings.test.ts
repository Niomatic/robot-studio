import { describe, expect, it } from 'vitest';
import { shopMachines, slicePlan, type MakeGroup, type MakeItem } from './build';
import { MATERIAL_FIELDS, filamentSettings, materialSettingFor, materialSettingText, normalizeMaterialSetting, normalizeMaterialSettings } from './materialSettings';
import { sliceOptions } from './slicing';
import type { ModuleDef, PrintSettings } from './types';
import { normalizeMachine, normalizeWorkshop } from './workshop';

const petg = { material: 'PETG', source: 'tested', values: { nozzle_c: 245, bed_c: 80, flow: 0.95, fan_pct: 40 }, print: { walls: 4, infill: 0.3 } };

describe('how a machine works a material', () => {
  it('holds the fields of its kind of machine, and nothing else', () => {
    expect(normalizeMaterialSetting(petg, 'printer')).toEqual({ material: 'PETG', source: 'tested', values: { nozzle_c: 245, bed_c: 80, flow: 0.95, fan_pct: 40 }, print: { walls: 4, infill: 0.3 } });
    // A laser's own: power, speed, passes, kerf, air — and one thickness of a sheet.
    expect(normalizeMaterialSetting({ material: 'Acrylic', thickness_mm: 3, source: 'estimated', values: { power_pct: 80, speed_mm_s: 15, passes: 1, air_assist: true } }, 'laser')).toMatchObject({ thickness_mm: 3, values: { air_assist: true } });
    expect(() => normalizeMaterialSetting({ ...petg, values: { power_pct: 80 } }, 'printer')).toThrow(/has no "power_pct": it holds nozzle_c \(°C\)/);
    expect(() => normalizeMaterialSetting({ ...petg, values: { nozzle_c: 600 } }, 'printer')).toThrow(/nozzle_c is a whole number from 150 to 450 °C/);
    expect(() => normalizeMaterialSetting({ ...petg, values: { nozzle_c: 245.5 } }, 'printer')).toThrow(/whole number/);
    expect(() => normalizeMaterialSetting({ material: 'Acrylic', source: 'tested', values: { air_assist: 1 } }, 'laser')).toThrow(/air_assist is true or false/);
    expect(() => normalizeMaterialSetting({ ...petg, thickness_mm: 3 }, 'printer')).toThrow(/thickness_mm belongs to a laser's or a mill's/);
    expect(() => normalizeMaterialSetting({ material: 'Acrylic', source: 'tested', values: { power_pct: 60 }, print: { walls: 3 } }, 'laser')).toThrow(/print belongs to a 3D printer/);
    expect(() => normalizeMaterialSetting({ ...petg, print: { down: '+z' } }, 'printer')).toThrow(/print.down is each part's own/);
    expect(() => normalizeMaterialSetting({ material: 'PETG', source: 'guessed', values: { nozzle_c: 240 } }, 'printer')).toThrow(/source is "estimated"/);
    expect(() => normalizeMaterialSetting({ material: 'PETG', source: 'tested', values: {} }, 'printer')).toThrow(/says something/);
    // One setting for each material and thickness.
    expect(() => normalizeMaterialSettings([petg, { ...petg, material: 'petg' }], 'printer')).toThrow(/petg is given twice/i);
    expect(normalizeMaterialSettings([{ material: 'Acrylic', thickness_mm: 3, source: 'tested', values: { power_pct: 60 } }, { material: 'Acrylic', thickness_mm: 6, source: 'tested', values: { power_pct: 95 } }], 'laser')).toHaveLength(2);
    // Every kind has its table, and each field says what it does.
    for (const fields of Object.values(MATERIAL_FIELDS)) for (const f of fields) expect(f.what.length).toBeGreaterThan(5);
  });

  it('finds the setting for a part: its sheet\'s thickness first, then the material as a whole', () => {
    const settings = normalizeMaterialSettings(
      [
        { material: 'Acrylic', thickness_mm: 3, source: 'tested', values: { power_pct: 60 } },
        { material: 'Acrylic', thickness_mm: 6, source: 'tested', values: { power_pct: 95, passes: 2 } },
        { material: 'Plywood', source: 'estimated', values: { power_pct: 70 } },
      ],
      'laser',
    );
    expect(materialSettingFor(settings, 'acrylic', 6)?.values.passes).toBe(2);
    expect(materialSettingFor(settings, 'Acrylic', 3)?.values.power_pct).toBe(60);
    // A thickness nobody gave a setting for, or a part whose thickness is unknown, takes only a setting for the material as a whole.
    expect(materialSettingFor(settings, 'Acrylic', 4)).toBeUndefined();
    expect(materialSettingFor(settings, 'Acrylic')).toBeUndefined();
    expect(materialSettingFor(settings, 'Plywood', 4)?.values.power_pct).toBe(70);
    expect(materialSettingFor(settings, 'PETG')).toBeUndefined();
  });

  it('is said in a few words', () => {
    expect(materialSettingText('printer', normalizeMaterialSetting(petg, 'printer'))).toBe('PETG: 245 °C nozzle · 80 °C bed · flow 0.95 · 40 % fan · 4 walls · 30 % infill (tested)');
    expect(materialSettingText('laser', normalizeMaterialSetting({ material: 'Acrylic', thickness_mm: 6, source: 'estimated', values: { power_pct: 95, speed_mm_s: 6, passes: 2, air_assist: true } }, 'laser'))).toBe('Acrylic 6 mm: 95 % power · 6 mm/s · 2 passes · air assist (estimated)');
    expect(materialSettingText('mill', normalizeMaterialSetting({ material: 'Aluminium 6061', source: 'estimated', values: { tool_mm: 6, spindle_rpm: 12000, feed_mm_min: 800, stepdown_mm: 0.5, coolant: false } }, 'mill'))).toBe('Aluminium 6061: Ø6 mm cutter · 12000 rpm · 800 mm/min feed · 0.5 mm depth of cut · no coolant (estimated)');
  });

  it('belongs to its machine, which keeps it when it is changed', () => {
    const printer = normalizeMachine({ name: 'Prusa MK4S', kind: 'printer', size: [250, 210, 220], materials: ['PETG'], materialSettings: [petg] });
    expect(normalizeMachine({ id: printer.id, name: 'The Prusa' }, printer).materialSettings).toHaveLength(1);
    expect(() => normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], materialSettings: [petg] })).toThrow(/has no "nozzle_c"/);
    // Read back from the workshop's file as it was written.
    expect(normalizeWorkshop(JSON.parse(JSON.stringify({ machines: [printer], chosen: {} }))).machines[0].materialSettings).toEqual(printer.materialSettings);
  });
});

describe('a printer\'s setting for a material, when a part is sliced', () => {
  const def = (print?: PrintSettings): Pick<ModuleDef, 'solid' | 'manufacturing'> => ({ solid: { features: [] } as never, manufacturing: { process: '3d-print', material: 'PETG', ...(print ? { print } : {}) } });
  const setup = { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', printer: 'Original Prusa MK4S 0.4 nozzle', print: '0.20mm SPEED @MK4S 0.4', filaments: { PETG: 'Prusament PETG @PGIS' } };

  it('is the structure a part starts from, its temperatures go to the slicer, and its print profile replaces the printer\'s', () => {
    const plain = normalizeMachine({ name: 'Prusa', kind: 'printer', size: [250, 210, 220], slicer: setup });
    const set = normalizeMachine({ ...plain, materialSettings: [{ ...petg, print_profile: '0.20mm STRUCTURAL @MK4S 0.4' }] });
    const before = slicePlan(def({ walls: 2, down: '+z' }), plain)!;
    const after = slicePlan(def({ walls: 2, down: '+z' }), set)!;
    // The part's own walls lie over the material's; the material's infill is kept.
    expect(after.print).toEqual({ walls: 2, infill: 0.3, down: '+z' });
    expect(after.filament_settings).toEqual({ nozzle_c: 245, bed_c: 80, flow: 0.95, fan_pct: 40 });
    expect(after.printProfile).toBe('0.20mm STRUCTURAL @MK4S 0.4');
    // A slice made before the setting is out of date after it.
    expect(after.key).not.toBe(before.key);
    // A printer without profiles of its maker takes the temperatures, not a print profile.
    const generic = slicePlan(def(), normalizeMachine({ ...set, slicer: null }))!;
    expect(generic.generic).toBe(true);
    expect(generic.printProfile).toBeUndefined();
    expect(generic.filament_settings?.nozzle_c).toBe(245);
  });

  it('says them to PrusaSlicer in its own options', () => {
    expect(sliceOptions(undefined, undefined, filamentSettings(normalizeMaterialSetting({ material: 'PETG', source: 'tested', values: { nozzle_c: 245, first_layer_c: 240, bed_c: 85, flow: 0.95, fan_pct: 40, max_flow_mm3s: 8, retract_mm: 0.8 } }, 'printer')))).toEqual([
      '--temperature', '245',
      '--first-layer-temperature', '240',
      '--bed-temperature', '85',
      '--first-layer-bed-temperature', '85',
      '--extrusion-multiplier', '0.95',
      '--min-fan-speed', '40',
      '--max-fan-speed', '40',
      '--filament-max-volumetric-speed', '8',
      '--filament-retract-length', '0.8',
    ]);
    // The first layer is as hot as the rest when nothing else is said.
    expect(sliceOptions(undefined, undefined, { nozzle_c: 230 })).toEqual(['--temperature', '230', '--first-layer-temperature', '230']);
  });
});

describe('a laser\'s setting beside the parts it cuts', () => {
  it('is the one for each part\'s sheet', () => {
    const laser = normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 10], materials: ['Acrylic'], materialSettings: [{ material: 'Acrylic', thickness_mm: 3, source: 'tested', values: { power_pct: 60 } }, { material: 'Acrylic', thickness_mm: 6, source: 'tested', values: { power_pct: 95 } }] });
    const item = (sheet_mm: number): MakeItem => ({ moduleId: `plate-${sheet_mm}`, name: `Plate ${sheet_mm}`, quantity: 1, refs: ['P1'], steps: [], sheet_mm, size_mm: [100, 80, sheet_mm], threads: [], fits: [], formats: [], file: 'plate' });
    const make: MakeGroup[] = [{ shop: 'laser-cut', process: 'laser-cut', material: 'Acrylic', items: [item(3), item(6), item(4)], pieces: 3, mass_g: 0 }];
    const [shop] = shopMachines(make, { machines: [laser], chosen: {} });
    // The 4 mm plate has none: what is set is what is used.
    expect(shop.settings.map((s) => s.thickness_mm)).toEqual([3, 6]);
  });
});
