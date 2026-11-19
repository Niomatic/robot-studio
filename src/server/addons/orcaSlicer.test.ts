import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADDON_HOST, addonManifest } from '@core/addons';
import type { PrintSettings } from '@core/types';
import type { SlicerDriver } from './host';

/** What the tests use of the add-on's modules, which are plain JavaScript loaded by their path — as the studio loads them. */
interface Preset {
  name: string;
  inherits?: string;
  includes: string[];
  instantiation: boolean;
  values: Record<string, unknown>;
}
interface VendorFile {
  id: string;
  name: string;
  version: string;
  models: { id: string; name: string; variants: string[] }[];
  machines: Preset[];
  processes: Preset[];
  filaments: Preset[];
}
interface Profiles {
  readVendor(id: string, bytes: Uint8Array, opts?: { presets?: boolean }): VendorFile;
  printers(file: VendorFile, model: string, variant: string): { name: string; bed_mm?: [number, number]; height_mm?: number }[];
  choices(file: VendorFile, library: VendorFile | undefined, printer: string): { prints: { name: string; filaments: string[] }[] };
  filamentValues(file: VendorFile, library: VendorFile | undefined, name: string): Record<string, unknown>;
}
interface Adapter {
  options(print: PrintSettings | undefined, compensation?: { hole_mm?: number; contour_mm?: number }): string[];
  settings(list: string[]): Record<string, string>;
  filamentOptions(f: Record<string, number> | undefined, plate?: string, printedOn?: boolean): string[];
  createDriver(): SlicerDriver;
}
const ADDON = join(process.cwd(), 'addons', 'orcaslicer');
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(join(ADDON, file)).href)) as T;
const { readVendor: readOrcaVendor, printers: orcaPrinters, choices: orcaChoices, filamentValues } = await load<Profiles>('profiles.mjs');
const { options, settings, filamentOptions, createDriver } = await load<Adapter>('index.mjs');
const MANIFEST = addonManifest(JSON.parse(readFileSync(join(ADDON, 'addon.json'), 'utf8')));

/**
 * The OrcaSlicer add-on (addons/orcaslicer): what its manifest declares, a part's settings as OrcaSlicer's own,
 * and OrcaSlicer's vendor profile files, read from bytes written here as the slicer writes them (its format 2) —
 * a small vendor with a parent preset and two printers, and a filament library. The real program and its real
 * files are in the slicer service's own test (src/server/slicer), where the program is given.
 */

const bytes: number[] = [];
const u8 = (n: number) => bytes.push(n & 255);
const u16 = (n: number) => bytes.push(n & 255, (n >> 8) & 255);
const u32 = (n: number) => bytes.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255);
const u64 = (n: number) => (u32(n), u32(0));
const f64 = (n: number) => bytes.push(...new Uint8Array(new Float64Array([n]).buffer));
const text = (s: string) => {
  const encoded = new TextEncoder().encode(s);
  u64(encoded.length);
  bytes.push(...encoded);
};
const texts = (list: string[]) => (u64(list.length), list.forEach(text));

/** The options of the test files: their keys, the type each is written as, and how a value of that type is written. */
const KEYS: [string, number][] = [
  ['printer_model', 3],
  ['printer_variant', 3],
  ['printable_area', 0x4006],
  ['printable_height', 1],
  ['compatible_printers', 0x4003],
  ['layer_height', 1],
  ['nozzle_diameter', 0x4001],
  ['support_type', 9],
  ['enable_support', 8],
  ['retraction_length', 0x4005],
  ['filament_colour', 0x4003],
  ['wall_loops', 2],
  ['fan_speeds', 0x4002],
  ['flags', 0x4008],
  ['extruder_offset', 0x400a],
  ['groups', 0x400b],
  ['outer_wall_speed', 5],
  ['bed_origin', 6],
  ['cool_plate_temp', 0x4002],
  ['hot_plate_temp', 0x4002],
];
const write = (type: number, value: any) => {
  if (type === 1 || type === 4) f64(value);
  else if (type === 2) u32(value);
  else if (type === 3) text(value);
  else if (type === 5) (f64(value[0]), u8(value[1] ? 1 : 0));
  else if (type === 6) (f64(value[0]), f64(value[1]));
  else if (type === 8) u8(value ? 1 : 0);
  // An enum: a name of the table by its index — or index 0 and the bare number.
  else if (type === 9) (u32(1), typeof value === 'number' ? (u16(0), u32(value)) : u16(value.index));
  else if (type === 0x4001) (u64(value.length), value.forEach(f64));
  else if (type === 0x4002) (u64(value.length), value.forEach(u32));
  else if (type === 0x4003) texts(value);
  else if (type === 0x4005) (u64(value.length), value.forEach((v: [number, boolean]) => (f64(v[0]), u8(v[1] ? 1 : 0))));
  else if (type === 0x4006) (u64(value.length), value.forEach((p: [number, number]) => (f64(p[0]), f64(p[1]))));
  else if (type === 0x4008) (u64(value.length), value.forEach((v: boolean) => u8(v ? 1 : 0)));
  else if (type === 0x400a) (u64(value.length), value.forEach((g: [number, number][]) => (u64(g.length), g.forEach((p) => (f64(p[0]), f64(p[1]))))));
  else if (type === 0x400b) (u64(value.length), value.forEach((g: number[]) => (u64(g.length), g.forEach(u32))));
  else throw new Error(`no writer for ${type}`);
};

interface Entry {
  name: string;
  inherits?: string;
  includes?: string[];
  parent?: boolean;
  values?: Record<string, unknown>;
}
const entries = (list: Entry[]) => {
  u32(list.length);
  for (const e of list) {
    text(e.name);
    text(`x/${e.name}.json`);
    const values = Object.entries(e.values ?? {});
    u32(values.length);
    for (const [key, value] of values) {
      const index = KEYS.findIndex(([k]) => k === key);
      u16(index);
      write(KEYS[index][1], value);
    }
    text(e.inherits ?? '');
    texts(e.includes ?? []);
    text('');
    text(e.parent ? 'false' : 'true');
    text('');
    text('');
    texts([]);
  }
};

/** A whole vendor file. */
function vendorFile(id: string, name: string, models: { id: string; technology?: number; variants: string[]; noBed?: string[] }[], process: Entry[], filament: Entry[], machine: Entry[], format = 2): Uint8Array {
  bytes.length = 0;
  u32(format);
  text(id);
  text('1.2.3.4');
  texts(KEYS.map(([key]) => key));
  u64(KEYS.length);
  KEYS.forEach(([, type]) => u16(type));
  texts(['', 'normal(auto)', 'tree(auto)']);
  u64(1);
  text(id);
  text(name);
  text(id);
  text('1.2.3');
  text('https://example.invalid/vendor.json');
  text('');
  u64(models.length);
  for (const model of models) {
    text(model.id);
    text(model.id);
    text('X1');
    u8(model.technology ?? 0);
    text('family');
    texts(model.variants);
    texts(['Generic PLA']);
    texts(model.noBed ?? []);
    for (let i = 0; i < 9; i++) text(i === 0 ? 'bed.stl' : '');
  }
  texts(['Generic PLA']);
  texts([]);
  entries(process);
  entries(filament);
  entries(machine);
  u64(0);
  const body = Uint8Array.from(bytes);
  bytes.length = 0;
  u32(0x4f52435a);
  u32(format);
  u64(body.length);
  u32(0);
  return Uint8Array.from([...bytes, ...body]);
}

const ACME = () =>
  vendorFile(
    'Acme',
    'Acme Printers',
    [
      { id: 'Acme One', variants: ['0.4', '0.6'], noBed: ['Cool Plate'] },
      { id: 'Acme Resin', technology: 1, variants: ['0.05'] },
    ],
    [
      { name: 'fdm_process_common', parent: true, values: { layer_height: 0.2, wall_loops: 2, enable_support: false, support_type: { index: 1 }, outer_wall_speed: [50, true] } },
      { name: '0.20mm Standard @Acme One', inherits: 'fdm_process_common', values: { compatible_printers: ['Acme One 0.4 nozzle'] } },
      { name: '0.30mm Draft @Acme One 0.6', inherits: 'fdm_process_common', values: { compatible_printers: ['Acme One 0.6 nozzle'], layer_height: 0.3, support_type: 7 } },
    ],
    [
      { name: 'Acme PLA @base', parent: true, inherits: 'fdm_filament_pla', values: { filament_colour: ['#FFFFFF'], retraction_length: [[0.8, false]], fan_speeds: [100, 80], flags: [true, false] } },
      { name: 'Acme PLA', inherits: 'Acme PLA @base', values: { compatible_printers: ['Acme One 0.4 nozzle', 'Acme One 0.6 nozzle'] } },
      { name: 'Acme PETG @0.6', inherits: 'Acme PLA @base', values: { compatible_printers: ['Acme One 0.6 nozzle'] } },
    ],
    [
      { name: 'fdm_machine_common', parent: true, values: { printable_height: 250, extruder_offset: [[[0, 0]], [[1, 2]]], groups: [[1, 2, 3], []], bed_origin: [0, 0] } },
      { name: 'fdm_acme_common', parent: true, inherits: 'fdm_machine_common', values: { printable_area: [[0, 0], [256, 0], [256, 256], [0, 256]] } },
      { name: 'Acme One start', parent: true, values: { printable_height: 240 } },
      { name: 'Acme One 0.4 nozzle', inherits: 'fdm_acme_common', includes: ['Acme One start'], values: { printer_model: 'Acme One', printer_variant: '0.4', nozzle_diameter: [0.4] } },
      { name: 'Acme One 0.6 nozzle', inherits: 'Acme One 0.4 nozzle', values: { printer_variant: '0.6', nozzle_diameter: [0.6] } },
    ],
  );

const LIBRARY = () =>
  vendorFile('OrcaFilamentLibrary', 'OrcaFilamentLibrary', [], [], [
    { name: 'fdm_filament_pla', parent: true, values: { cool_plate_temp: [35], hot_plate_temp: [0] } },
    { name: 'Generic PLA @System', inherits: 'fdm_filament_pla' },
    { name: 'Other PLA @Other One', inherits: 'fdm_filament_pla', values: { compatible_printers: ['Other One 0.4 nozzle'] } },
  ], []);

describe('the OrcaSlicer add-on', () => {
  it('declares its slicer as data: what it is, its two numbers, its plates, and the pinned program it runs', () => {
    expect(MANIFEST).toMatchObject({ id: 'robotstudio.orcaslicer', host: ADDON_HOST, main: 'index.mjs' });
    const [slicer, ...rest] = MANIFEST.provides.slicers ?? [];
    expect(rest).toEqual([]);
    expect(slicer).toMatchObject({ id: 'orcaslicer', name: 'OrcaSlicer', compensation: 'two', example: { vendor: 'BBL', model: 'Bambu Lab P1S' } });
    expect(slicer.plates?.map((plate) => plate.name)).toEqual(['Textured PEI Plate', 'High Temp Plate', 'Cool Plate', 'Engineering Plate', 'Textured Cool Plate', 'Supertack Plate']);
    // The program is not the add-on: a pinned download, held to its size and checksum, fetched after the person's yes.
    expect(slicer.program).toMatchObject({ version: '2.5.1', licence: 'AGPL-3.0', exe: 'orca-slicer', env: 'ROBOT_STUDIO_ORCASLICER' });
    expect(slicer.program.assets['win32-x64']).toMatchObject({ file: 'OrcaSlicer_Windows_V2.5.1_x64_portable.zip', size: 201859696, sha256: 'f73194789c9a114974e3587f646bb627fa69c7686d949bf040fdb710c41515e8' });
    expect(slicer.program.assets['win32-x64'].url).toMatch(/^https:\/\/github\.com\/OrcaSlicer\/OrcaSlicer\/releases\/download\//);
    // And it brings the driver it declares.
    expect(createDriver().id).toBe('orcaslicer');
  });

  it("lays a part's settings over its process profile as its own settings, and nothing the part does not say", () => {
    expect(options(undefined)).toEqual([]);
    expect(options({ layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'bed', brim_mm: 5 })).toEqual(['layer_height=0.2', 'wall_loops=4', 'sparse_infill_density=40%', 'sparse_infill_pattern=gyroid', 'enable_support=1', 'support_on_build_plate_only=1', 'brim_type=outer_only', 'brim_width=5']);
    expect(options({ supports: 'everywhere', brim_mm: 0 })).toEqual(['enable_support=1', 'support_on_build_plate_only=0', 'brim_type=no_brim', 'brim_width=0']);
    expect(options({ supports: 'none' })).toEqual(['enable_support=0']);
    // A part printed solid is filled in straight lines, whatever pattern it names.
    expect(options({ infill: 1, pattern: 'gyroid' })).toEqual(['sparse_infill_density=100%', 'sparse_infill_pattern=rectilinear']);
    expect(settings(['layer_height=0.2', 'sparse_infill_density=40%', 'brim_type=outer_only'])).toEqual({ layer_height: '0.2', sparse_infill_density: '40%', brim_type: 'outer_only' });
  });

  it('is handed a calibration as a number for holes and one for outsides, and lays both', () => {
    expect(options({ walls: 3 }, { hole_mm: 0.08, contour_mm: -0.03 })).toEqual(['wall_loops=3', 'xy_hole_compensation=0.08', 'xy_contour_compensation=-0.03']);
    // Nothing off: nothing laid over the profile.
    expect(options(undefined, { hole_mm: 0, contour_mm: 0 })).toEqual([]);
  });

  it("lays the printer's setting for a material over the filament profile, the bed's temperature for the plate sliced for", () => {
    expect(filamentOptions(undefined, 'Cool Plate')).toEqual([]);
    expect(filamentOptions({ nozzle_c: 245, bed_c: 80, flow: 0.95, fan_pct: 40, max_flow_mm3s: 9, retract_mm: 0.8 }, 'Textured PEI Plate')).toEqual(['nozzle_temperature=245', 'nozzle_temperature_initial_layer=245', 'textured_plate_temp=80', 'textured_plate_temp_initial_layer=80', 'filament_flow_ratio=0.95', 'fan_min_speed=40', 'fan_max_speed=40', 'filament_max_volumetric_speed=9', 'filament_retraction_length=0.8']);
    expect(filamentOptions({ first_layer_c: 250 }, 'Cool Plate')).toEqual(['nozzle_temperature_initial_layer=250']);
    // A plate the filament is not printed on keeps its 0: the bed's temperature is not set there.
    expect(filamentOptions({ bed_c: 80 }, 'Cool Plate', false)).toEqual([]);
    expect(filamentOptions({ bed_c: 0 }, 'Cool Plate')).toEqual([]);
  });
});

describe('OrcaSlicer\'s vendor profile files', () => {
  it('reads a vendor with its filament printer models, and its presets with every kind of value read past', () => {
    const acme = readOrcaVendor('Acme', ACME());
    expect(acme).toMatchObject({ id: 'Acme', name: 'Acme Printers', version: '1.2.3.4' });
    // The resin printer is none of ours.
    expect(acme.models).toEqual([{ id: 'Acme One', name: 'Acme One', variants: ['0.4', '0.6'] }]);
    expect(acme.processes.map((p) => p.name)).toEqual(['fdm_process_common', '0.20mm Standard @Acme One', '0.30mm Draft @Acme One 0.6']);
    expect(acme.machines.find((m) => m.name === 'Acme One 0.6 nozzle')).toEqual({ name: 'Acme One 0.6 nozzle', inherits: 'Acme One 0.4 nozzle', includes: [], instantiation: true, values: { printer_variant: '0.6', nozzle_diameter: [0.6] } });
    expect(acme.filaments.find((f) => f.name === 'Acme PLA @base')).toMatchObject({ instantiation: false, values: {} });
    // For a list of makers, the presets are not read at all.
    expect(readOrcaVendor('Acme', ACME(), { presets: false })).toMatchObject({ name: 'Acme Printers', models: [{ id: 'Acme One' }], machines: [], processes: [], filaments: [] });
  });

  it('says what it cannot read: another file, another format, a file cut short', () => {
    expect(() => readOrcaVendor('Acme', new Uint8Array(40))).toThrow(/not a profile file of OrcaSlicer/);
    expect(() => readOrcaVendor('Acme', vendorFile('Acme', 'Acme', [], [], [], [], 3))).toThrow(/of format 3; this add-on reads format 2/);
    const whole = ACME();
    expect(() => readOrcaVendor('Acme', whole.subarray(0, whole.length - 30))).toThrow(/ends in the middle|longer than itself/);
    expect(() => readOrcaVendor('Acme', Uint8Array.from([...whole, 0]))).toThrow(/goes on after its last preset/);
  });

  it('finds a model\'s printer profiles with the bed each inherits', () => {
    const acme = readOrcaVendor('Acme', ACME());
    // The area comes from the parent, the height from what the preset includes — laid over the parent's.
    expect(orcaPrinters(acme, 'Acme One', '0.4')).toEqual([{ name: 'Acme One 0.4 nozzle', bed_mm: [256, 256], height_mm: 240 }]);
    // The 0.6 nozzle inherits the 0.4 one, and is its own variant.
    expect(orcaPrinters(acme, 'Acme One', '0.6')).toEqual([{ name: 'Acme One 0.6 nozzle', bed_mm: [256, 256], height_mm: 240 }]);
    expect(orcaPrinters(acme, 'Acme One', '0.8')).toEqual([]);
  });

  it('gives the print and filament profiles that go with a printer: the vendor\'s own, then the library\'s for any printer', () => {
    const [acme, library] = [readOrcaVendor('Acme', ACME()), readOrcaVendor('OrcaFilamentLibrary', LIBRARY())];
    expect(orcaChoices(acme, library, 'Acme One 0.4 nozzle')).toEqual({ prints: [{ name: '0.20mm Standard @Acme One', filaments: ['Acme PLA', 'Generic PLA @System'] }] });
    expect(orcaChoices(acme, library, 'Acme One 0.6 nozzle').prints).toEqual([{ name: '0.30mm Draft @Acme One 0.6', filaments: ['Acme PLA', 'Acme PETG @0.6', 'Generic PLA @System'] }]);
    // Without the library, the vendor's own alone.
    expect(orcaChoices(acme, undefined, 'Acme One 0.4 nozzle').prints[0].filaments).toEqual(['Acme PLA']);
    // A filament's bed temperatures by plate, with what it inherits from the library: 0 where it is not printed.
    expect(filamentValues(acme, library, 'Acme PLA')).toMatchObject({ cool_plate_temp: [35], hot_plate_temp: [0] });
  });
});
