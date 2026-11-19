import type { SlicerChoices, SlicerModel, SlicerPrinter } from './slicing';

/**
 * OrcaSlicer's own profile files, read as it writes them (brief 185). A release ships each maker of printers as
 * one binary file, "<Vendor>.opc": a 20-byte header, then the option keys with their types, the names of enum
 * values, the vendor with its printer models, and three lists of presets — process, filament, machine — each in
 * source form: its own values, and the names of what it inherits and includes. The layout is the one of
 * src/libslic3r/PresetCacheFormat.cpp at v2.5.1 (format 2), read whole on all 72 files it ships. Pure: bytes in.
 */

const MAGIC = 0x4f52435a; // the bytes "ZCRO"
const FORMAT = 2;
/** A vector of the type beside it: coFloats is coFloat + this. */
const VECTOR = 0x4000;

/** The values this reader keeps; every other option is read past. */
const KEPT = new Set(['printer_model', 'printer_variant', 'nozzle_diameter', 'printable_area', 'printable_height', 'compatible_printers', 'filament_type', 'default_bed_type']);

export interface OrcaPreset {
  name: string;
  /** The preset whose values lie under this one's; empty for a root. */
  inherits: string;
  /** Presets whose values are laid between the parent's and its own. */
  includes: string[];
  /** A preset a person can choose; the others are parents only. */
  instantiation: boolean;
  /** Its own values of the kept keys, nothing inherited. */
  values: Record<string, unknown>;
}

export interface OrcaVendorFile {
  /** The vendor as its file is named: what a setup names. */
  id: string;
  name: string;
  version: string;
  /** Its filament (FFF) printer models, each with its nozzle variants. */
  models: SlicerModel[];
  processes: OrcaPreset[];
  filaments: OrcaPreset[];
  machines: OrcaPreset[];
}

class Reader {
  private at = 0;
  private readonly view: DataView;
  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  get done(): boolean {
    return this.at === this.bytes.length;
  }
  private step(n: number): number {
    const from = this.at;
    if (from + n > this.bytes.length) throw new Error('The profile file ends in the middle of a value.');
    this.at += n;
    return from;
  }
  skip(n: number): void {
    this.step(n);
  }
  u8(): number {
    return this.view.getUint8(this.step(1));
  }
  u16(): number {
    return this.view.getUint16(this.step(2), true);
  }
  u32(): number {
    return this.view.getUint32(this.step(4), true);
  }
  i32(): number {
    return this.view.getInt32(this.step(4), true);
  }
  f64(): number {
    return this.view.getFloat64(this.step(8), true);
  }
  /** A count or a length: 64 bits on disk, never more than the file is long. */
  count(): number {
    const n = Number(this.view.getBigUint64(this.step(8), true));
    if (n > this.bytes.length) throw new Error('The profile file names a length longer than itself.');
    return n;
  }
  text(): string {
    const n = this.count();
    const from = this.step(n);
    return new TextDecoder().decode(this.bytes.subarray(from, from + n));
  }
  texts(): string[] {
    return Array.from({ length: this.count() }, () => this.text());
  }
}

/** One option's value, by the type it was written as. `keep` false reads past it. */
function value(r: Reader, type: number, enums: string[], keep: boolean): unknown {
  const many = <T>(one: () => T): T[] => Array.from({ length: r.count() }, one);
  const point = (): [number, number] => [r.f64(), r.f64()];
  const part = (): [number, boolean] => [r.f64(), r.u8() !== 0];
  switch (type) {
    case 1: // a float
    case 4: // a percent
      return r.f64();
    case 2:
      return r.i32();
    case 3:
      return r.text();
    case 5: // a float or a percent
      return part();
    case 6:
      return point();
    case 7:
      return [r.f64(), r.f64(), r.f64()];
    case 8:
      return r.u8() !== 0;
    case 9: // an enum, or several: each a name of the table, or — index 0 — a bare number
    case 9 + VECTOR:
      return Array.from({ length: r.u32() }, () => {
        const index = r.u16();
        return index ? enums[index] : r.i32();
      });
    case 1 + VECTOR:
    case 4 + VECTOR: {
      const n = r.count();
      if (!keep) return r.skip(n * 8);
      return Array.from({ length: n }, () => r.f64());
    }
    case 2 + VECTOR:
      return r.skip(r.count() * 4);
    case 3 + VECTOR:
      return r.texts();
    case 5 + VECTOR:
      return r.skip(r.count() * 9);
    case 6 + VECTOR:
      return keep ? many(point) : r.skip(r.count() * 16);
    case 8 + VECTOR:
      return r.skip(r.count());
    case 10 + VECTOR: // groups of points
      return many(() => r.skip(r.count() * 16));
    case 11 + VECTOR: // groups of ints
      return many(() => r.skip(r.count() * 4));
    default:
      throw new Error(`The profile file holds an option of a type this reader does not know (${type}).`);
  }
}

/**
 * Reads a vendor's profile file. `presets` false stops after the vendor and its printer models — what a list of
 * makers needs — and leaves the three lists empty.
 */
export function readOrcaVendor(id: string, bytes: Uint8Array, opts: { presets?: boolean } = {}): OrcaVendorFile {
  const r = new Reader(bytes);
  if (bytes.length < 24 || r.u32() !== MAGIC) throw new Error(`${id}: not a profile file of OrcaSlicer.`);
  const format = r.u32();
  if (format !== FORMAT) throw new Error(`${id}: its profile file is of format ${format}; Robot Studio reads format ${FORMAT}, which OrcaSlicer 2.5 writes.`);
  r.skip(12); // the length of the rest, and its checksum
  if (r.u32() !== FORMAT) throw new Error(`${id}: its profile file does not say the format it was announced as.`);
  r.text(); // the vendor's name once more
  const version = r.text();
  const keys = r.texts();
  const types = Array.from({ length: r.count() }, () => r.u16());
  const enums = r.texts();
  if (types.length !== keys.length) throw new Error(`${id}: its profile file names ${keys.length} options and ${types.length} types.`);

  const out: OrcaVendorFile = { id, name: id, version, models: [], processes: [], filaments: [], machines: [] };
  for (let vendors = r.count(); vendors > 0; vendors--) {
    r.text(); // the key it is filed under
    const name = r.text();
    r.text(); // its id
    r.text(); // its version as a profile
    r.text(); // where it is updated from
    r.text(); // its change log
    out.name = name || out.name;
    for (let models = r.count(); models > 0; models--) {
      const model = { id: r.text(), name: r.text() };
      r.text(); // the maker's own code of the model
      const technology = r.u8();
      r.text(); // its family
      const variants = r.texts();
      r.texts(); // default materials
      r.texts(); // bed types it does not take
      for (let i = 0; i < 9; i++) r.text(); // bed model, textures, hotend model
      // Filament printers only: technology 0.
      if (technology === 0 && variants.length) out.models.push({ id: model.id, name: model.name || model.id, variants });
    }
    r.texts(); // default filaments
    r.texts(); // default resins
  }
  if (opts.presets === false) return out;

  const list = (): OrcaPreset[] =>
    Array.from({ length: r.u32() }, () => {
      const name = r.text();
      r.text(); // its file in the vendor's folder
      const values: Record<string, unknown> = {};
      for (let options = r.u32(); options > 0; options--) {
        const index = r.u16();
        if (index >= keys.length) throw new Error(`${id}: a preset names an option its profile file does not list.`);
        const keep = KEPT.has(keys[index]);
        const read = value(r, types[index], enums, keep);
        if (keep) values[keys[index]] = read;
      }
      const inherits = r.text();
      const includes = r.texts();
      r.text(); // description
      const instantiation = r.text() === 'true';
      r.text(); // setting id
      r.text(); // filament id
      r.texts(); // the names it had before
      return { name, inherits, includes, instantiation, values };
    });
  out.processes = list();
  out.filaments = list();
  out.machines = list();
  r.skip(8); // how many errors its parse counted
  if (!r.done) throw new Error(`${id}: its profile file goes on after its last preset.`);
  return out;
}

/** The values of a preset with what it inherits and includes laid under them, among the presets of its kind. */
function resolver(presets: OrcaPreset[], more: OrcaPreset[] = []): (name: string) => Record<string, unknown> {
  const byName = new Map<string, OrcaPreset>();
  for (const preset of [...more, ...presets]) byName.set(preset.name, preset);
  const known = new Map<string, Record<string, unknown>>();
  const resolve = (name: string, seen: string[]): Record<string, unknown> => {
    const ready = known.get(name);
    if (ready) return ready;
    const preset = byName.get(name);
    if (!preset || seen.includes(name)) return {};
    const out = { ...(preset.inherits ? resolve(preset.inherits, [...seen, name]) : {}) };
    for (const include of preset.includes) Object.assign(out, resolve(include, [...seen, name]));
    Object.assign(out, preset.values);
    known.set(name, out);
    return out;
  };
  return (name) => resolve(name, []);
}

/** The printer profiles of a model in a nozzle variant, each with the bed it says the printer has. */
export function orcaPrinters(file: OrcaVendorFile, model: string, variant: string): SlicerPrinter[] {
  const resolved = resolver(file.machines);
  const names = new Set([model, file.models.find((m) => m.id === model)?.name ?? model]);
  const out: SlicerPrinter[] = [];
  for (const machine of file.machines) {
    if (!machine.instantiation) continue;
    const values = resolved(machine.name);
    if (!names.has(String(values.printer_model ?? '')) || String(values.printer_variant ?? '') !== variant) continue;
    const area = Array.isArray(values.printable_area) ? (values.printable_area as [number, number][]) : [];
    const span = (axis: 0 | 1) => Math.max(...area.map((p) => p[axis])) - Math.min(...area.map((p) => p[axis]));
    const height = Number(values.printable_height);
    out.push({ name: machine.name, ...(area.length > 2 ? { bed_mm: [span(0), span(1)] as [number, number] } : {}), ...(height > 0 ? { height_mm: height } : {}) });
  }
  return out;
}

/** The bed plate a printer profile says the printer comes with ("Textured PEI Plate"), where it says one. */
export function orcaBedType(file: OrcaVendorFile, printer: string): string | undefined {
  const plate = resolver(file.machines)(printer).default_bed_type;
  const name = Array.isArray(plate) ? plate[0] : plate;
  return typeof name === 'string' && name ? name : undefined;
}

/**
 * The print profiles that go with a printer profile, and the filament profiles it may be used with: the vendor's
 * own that name the printer, then the filament library's that name it or name no printer at all (they are for
 * any). OrcaSlicer does not tie a filament to a print profile, so every print profile has the same filaments.
 */
export function orcaChoices(file: OrcaVendorFile, library: OrcaVendorFile | undefined, printer: string): SlicerChoices {
  const goesWith = (presets: OrcaPreset[], more: OrcaPreset[], anyPrinter: boolean): string[] => {
    const resolved = resolver(presets, more);
    return presets
      .filter((preset) => {
        if (!preset.instantiation) return false;
        const printers = resolved(preset.name).compatible_printers;
        const list = Array.isArray(printers) ? (printers as string[]) : [];
        return list.length ? list.includes(printer) : anyPrinter;
      })
      .map((preset) => preset.name);
  };
  // A vendor's filaments may inherit the library's: its presets are known while the vendor's are resolved.
  const filaments = [...new Set([...goesWith(file.filaments, library?.filaments ?? [], false), ...(library ? goesWith(library.filaments, [], true) : [])])];
  return { prints: goesWith(file.processes, [], false).map((name) => ({ name, filaments })) };
}
