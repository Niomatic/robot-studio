import { describe, expect, it } from 'vitest';
import { orcaChoices, orcaPrinters, readOrcaVendor } from './orcaProfiles';

/**
 * OrcaSlicer's vendor profile files, read from bytes written here as the slicer writes them (its format 2): a
 * small vendor with a parent preset and two printers, and a filament library. The real files are read in the
 * slicer's own test (src/server/slicer), where the program is given.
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
    { name: 'fdm_filament_pla', parent: true },
    { name: 'Generic PLA @System', inherits: 'fdm_filament_pla' },
    { name: 'Other PLA @Other One', inherits: 'fdm_filament_pla', values: { compatible_printers: ['Other One 0.4 nozzle'] } },
  ], []);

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
    expect(() => readOrcaVendor('Acme', vendorFile('Acme', 'Acme', [], [], [], [], 3))).toThrow(/of format 3; Robot Studio reads format 2/);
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
  });
});
