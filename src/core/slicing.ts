import type { FilamentSettings } from './materialSettings';
import type { PrintSettings } from './types';

/**
 * Slicing a printed part (brief 174): which of a slicer's own profiles a printer is sliced with, what a part's
 * settings and its printer's calibration come to, and what the sliced file says of the job. Pure: the words to and
 * from a slicer. Running one is the server's (src/server/slicer). PrusaSlicer is the app's own slicer; any other
 * comes with an add-on (brief 200), which declares it as data — the spec below — and drives it in the server.
 */

/** The id of a slicer: "prusaslicer" is the app's own. */
export type SlicerCore = string;

/** A slicer as the core and the window know one: what it is and how it is told things — no code. */
export interface SlicerSpec {
  id: SlicerCore;
  name: string;
  /** What it is for, in a line. */
  what: string;
  /** How a calibration is told to it: one number that moves every wall, or a number for holes and one for outsides. */
  compensation: 'one' | 'two';
  /** The bed plates it names, where it wants the plate a part is sliced for named; each with what tells it apart. */
  plates?: { name: string; is: string }[];
  /** A vendor and a printer model as it writes them, for what is said when one is not given right. */
  example?: { vendor: string; model: string };
}

/** What installing a slicer's program downloads on one platform: a pinned release, held to its size and SHA-256. */
export interface SlicerAsset {
  file: string;
  url: string;
  sha256: string;
  size: number;
  /** The folder the program is in, once unpacked, inside the studio's folder for this slicer. */
  folder: string;
  /** The archive holds the program's files themselves, not a folder of them: it is unpacked into `folder`. */
  flat?: boolean;
}

/** A slicer's program: the release the studio installs, and where else a copy may be. */
export interface SlicerProgramSpec {
  version: string;
  source: string;
  licence: string;
  /** The program's file name without ".exe". */
  exe: string;
  /** An environment variable that names another copy of it. */
  env?: string;
  /** Where its own installer puts it, under Program Files. */
  installed?: string[];
  /** By platform and architecture: "win32-x64". */
  assets: Record<string, SlicerAsset>;
}

/**
 * The app's own slicer. It is the first: a printer is sliced with it unless its profiles are another slicer's, and
 * it alone slices a printer no slicer has profiles of, with a generic profile.
 */
export const PRUSASLICER: SlicerSpec = {
  id: 'prusaslicer',
  name: 'PrusaSlicer',
  what: 'The first slicer: a printer is sliced with it unless its profiles are another slicer\'s, and it makes the generic profile of a printer no slicer knows.',
  compensation: 'one',
  example: { vendor: 'PrusaResearch', model: 'MK4S' },
};

let addedSlicers: SlicerSpec[] = [];

/** Puts the slicers of the added add-ons in effect — on the server and in every window, as the libraries are. */
export function setAddonSlicers(specs: SlicerSpec[]): void {
  addedSlicers = specs.filter((spec, i) => spec.id !== PRUSASLICER.id && specs.findIndex((other) => other.id === spec.id) === i);
}

/** Every slicer in effect: the app's own first, then those the added add-ons bring. */
export const slicerSpecs = (): SlicerSpec[] => [PRUSASLICER, ...addedSlicers];
/** What a slicer is; undefined for one whose add-on is not added here. */
export const slicerSpec = (core: SlicerCore | undefined): SlicerSpec | undefined => slicerSpecs().find((spec) => spec.id === (core ?? PRUSASLICER.id));
/** A slicer's name; its id while its add-on is not added. */
export const slicerName = (core: SlicerCore | undefined): string => slicerSpec(core)?.name ?? core ?? PRUSASLICER.name;
/** The bed plates the slicers in effect name, each once. */
export const bedPlates = (): { name: string; is: string }[] => slicerSpecs().flatMap((spec) => spec.plates ?? []).filter((plate, i, all) => all.findIndex((other) => other.name === plate.name) === i);

/** The slicer a setup names; one that names none is PrusaSlicer's, as every setup was before there were two. */
export const coreOf = (setup: { core?: SlicerCore } | undefined): SlicerCore => setup?.core ?? PRUSASLICER.id;

/**
 * The profiles of a slicer a printer is sliced with, by their names in the slicer's own vendor bundles: nothing
 * of a profile is copied here, so a newer slicer brings its newer profiles.
 */
export interface SlicerSetup {
  /** The slicer whose profiles these are, by its id; absent for PrusaSlicer. */
  core?: SlicerCore;
  /** The vendor bundle the profiles are in: "PrusaResearch", "Creality". */
  vendor: string;
  /** The printer model in that bundle and its variant, which is the nozzle: "MK4S", "0.4". */
  model: string;
  variant: string;
  /** The printer profile: "Original Prusa MK4S 0.4 nozzle". */
  printer: string;
  /** The print profile every part starts from; a part's own settings are laid over it. */
  print: string;
  /** The filament profile of each material the printer is set up for: { "PETG": "Generic PETG @MK4S" }. */
  filaments: Record<string, string>;
  /** Found by the studio itself from the printer's name, and checked against its bed: nobody chose it. A person or an agent may change it. */
  auto?: boolean;
}

const NAME = /^[^\x00-\x1f"<>|]{1,120}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,59}$/;
/** PrusaSlicer's model ids are plain words; another slicer may name a model as people write it: "Bambu Lab P1S", "Creality K1 (0.4 nozzle)". */
const MODEL_NAME = /^[A-Za-z0-9][^\x00-\x1f"<>|;]{0,79}$/;

/** A slicer setup from untrusted input (the window's form, MCP, the workshop's file), validated as a whole. */
export function normalizeSlicerSetup(raw: any): SlicerSetup {
  if (!raw || typeof raw !== 'object') throw new Error('slicer is { core, vendor, model, variant, printer, print, filaments }: the profiles of a slicer this printer is sliced with (list_slicer_profiles names them).');
  // Which slicer: its id. One whose add-on is not added here is kept — its profiles are names; slicing says what is missing.
  if (raw.core !== undefined && (typeof raw.core !== 'string' || !/^[a-z][a-z0-9-]{1,23}$/.test(raw.core))) throw new Error(`slicer.core is the id of a slicer: ${slicerSpecs().map((spec) => spec.id).join(', ')}.`);
  const core: SlicerCore = raw.core ?? PRUSASLICER.id;
  const slicer = slicerName(core);
  const example = slicerSpec(core)?.example ?? PRUSASLICER.example!;
  const id = (key: 'vendor' | 'model' | 'variant') => {
    const value = String(raw[key] ?? '').trim();
    if (!(key === 'model' && core !== PRUSASLICER.id ? MODEL_NAME : ID).test(value)) throw new Error(`slicer.${key} names ${key === 'vendor' ? `a vendor bundle of ${slicer} ("${example.vendor}")` : key === 'model' ? `a printer model of that vendor ("${example.model}")` : 'the nozzle variant of the model ("0.4")'}.`);
    return value;
  };
  const name = (key: 'printer' | 'print') => {
    const value = String(raw[key] ?? '').trim();
    if (!NAME.test(value)) throw new Error(`slicer.${key} is the name of a ${key} profile of ${slicer}, as list_slicer_profiles gives it.`);
    return value;
  };
  const filaments: Record<string, string> = {};
  const given = raw.filaments ?? {};
  if (typeof given !== 'object' || Array.isArray(given) || Object.keys(given).length > 24) throw new Error('slicer.filaments names a filament profile for each material: { "PETG": "Generic PETG @MK4S" }.');
  for (const [material, profile] of Object.entries(given)) {
    const key = material.trim().slice(0, 40);
    const value = String(profile ?? '').trim();
    if (!key || !NAME.test(value)) throw new Error(`slicer.filaments: "${material}" needs the name of a filament profile of ${slicer}.`);
    filaments[key] = value;
  }
  return { ...(core !== PRUSASLICER.id ? { core } : {}), vendor: id('vendor'), model: id('model'), variant: id('variant'), printer: name('printer'), print: name('print'), filaments, ...(raw.auto === true ? { auto: true } : {}) };
}

/** The filament profile a material is sliced with, by its name whatever its case. */
export function filamentFor(setup: SlicerSetup, material: string | undefined): string | undefined {
  const wanted = material?.trim().toLowerCase();
  return Object.entries(setup.filaments).find(([name]) => name.toLowerCase() === wanted)?.[1];
}

// ───────────── the slicer's vendor bundles ─────────────

export interface SlicerModel {
  id: string;
  name: string;
  /** Its variants, which are nozzles: "0.4", "0.6", "HF0.4". */
  variants: string[];
}

export interface SlicerVendor {
  /** The bundle's file name without ".ini": what a setup names. */
  id: string;
  name: string;
  models: SlicerModel[];
}

/**
 * The printers a vendor bundle of PrusaSlicer holds: its filament (FFF) printer models with their variants. Only the
 * sections that say so are read — which profile goes with which printer is asked of PrusaSlicer itself.
 */
export function vendorOf(id: string, ini: string): SlicerVendor {
  const vendor: SlicerVendor = { id, name: id, models: [] };
  let section = '';
  let model: (SlicerModel & { technology?: string }) | undefined;
  const close = () => {
    if (model && model.variants.length && (model.technology ?? 'FFF') === 'FFF') vendor.models.push({ id: model.id, name: model.name, variants: model.variants });
    model = undefined;
  };
  for (const raw of ini.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const head = /^\[(.+)\]$/.exec(line);
    if (head) {
      close();
      section = head[1];
      if (section.startsWith('printer_model:')) model = { id: section.slice('printer_model:'.length), name: section.slice('printer_model:'.length), variants: [] };
      continue;
    }
    const at = line.indexOf('=');
    if (at < 0) continue;
    const [key, value] = [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    if (section === 'vendor' && key === 'name') vendor.name = value;
    if (!model) continue;
    // "&&" is how a bundle writes "&" for a menu.
    if (key === 'name') model.name = value.replaceAll('&&', '&');
    if (key === 'variants') model.variants = value.split(';').map((v) => v.trim()).filter(Boolean);
    if (key === 'technology') model.technology = value;
  }
  close();
  return vendor;
}

const squash = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * The printer model of the slicer a machine most likely is, by its name: the longest model name that the machine's own
 * maker-and-model or name holds, in the variant of its nozzle. A likeness of names only — whoever uses it checks the bed.
 */
export function matchModel(machine: { name: string; model?: string; nozzle_mm?: number }, vendors: SlicerVendor[]): Pick<SlicerSetup, 'vendor' | 'model' | 'variant'> | undefined {
  const own = squash(`${machine.model ?? ''} ${machine.name}`);
  const nozzle = String(machine.nozzle_mm ?? 0.4);
  let best: { vendor: string; model: string; variant: string; length: number } | undefined;
  for (const vendor of vendors) {
    for (const model of vendor.models) {
      const name = squash(model.name);
      if (name.length > 4 && own.includes(name) && name.length > (best?.length ?? 0) && model.variants.includes(nozzle)) best = { vendor: vendor.id, model: model.id, variant: nozzle, length: name.length };
    }
  }
  return best && { vendor: best.vendor, model: best.model, variant: best.variant };
}

/** PrusaSlicer's own configuration file for a data folder in which one printer model is installed. */
export const appConfig = (setup: Pick<SlicerSetup, 'vendor' | 'model' | 'variant'>): string => `[vendor:${setup.vendor}]\nmodel:${setup.model} = "${setup.variant}"\n`;

// ───────────── a part's settings and a printer's calibration, as the slicer's options ─────────────

/** To a hundredth of a millimetre: finer than that no printer follows. */
const round2 = (n: number) => Math.round(n * 100) / 100 || 0;

/**
 * What a calibration comes to in PrusaSlicer, which has one number for both: every wall is moved by it ("XY size
 * compensation", positive outward), so holes cannot be opened and outsides shrunk on their own. With both measured,
 * the number that leaves the same error on each; with one, the number that makes that one right.
 */
export interface XyCompensation {
  /** Positive: every wall moves outward — outsides grow, holes shrink. */
  xy_mm: number;
  /** What then stays off, mm, positive for "still small"; absent for what was not measured. */
  holesLeft_mm?: number;
  outsidesLeft_mm?: number;
}

/** `off` is what a calibration says: by how much holes and outsides come out small (core/workshop.ts `compensation`). */
export function xyCompensation(off: { hole_mm?: number; outside_mm?: number }): XyCompensation {
  const { hole_mm, outside_mm } = off;
  const forHoles = hole_mm === undefined ? undefined : -hole_mm / 2;
  const forOutsides = outside_mm === undefined ? undefined : outside_mm / 2;
  const xy = round2(forHoles !== undefined && forOutsides !== undefined ? (forHoles + forOutsides) / 2 : (forHoles ?? forOutsides ?? 0));
  return {
    xy_mm: xy,
    ...(hole_mm !== undefined ? { holesLeft_mm: round2(hole_mm + 2 * xy) } : {}),
    ...(outside_mm !== undefined ? { outsidesLeft_mm: round2(outside_mm - 2 * xy) } : {}),
  };
}

/** The same in a sentence, for the person who would otherwise expect both to come out right. */
export function xyCompensationText(c: XyCompensation): string {
  const left = (what: string, by: number | undefined) => (by === undefined || Math.abs(by) < 0.005 ? [] : [`${what} still come out about ${Math.abs(by).toFixed(2)} mm ${by > 0 ? 'small' : 'large'}`]);
  const rest = [...left('holes', c.holesLeft_mm), ...left('outsides', c.outsidesLeft_mm)];
  if (c.holesLeft_mm !== undefined && c.outsidesLeft_mm === undefined) rest.push('outside sizes move by the same amount and were not measured');
  if (c.outsidesLeft_mm !== undefined && c.holesLeft_mm === undefined) rest.push('holes move by the same amount and were not measured');
  return `XY size compensation ${c.xy_mm > 0 ? '+' : ''}${c.xy_mm} mm${rest.length ? ` — PrusaSlicer has one number for holes and outsides: ${rest.join(', ')}` : ''}`;
}

/**
 * The options a part's own print settings and its printer's calibration lay over the slicer's profiles. A setting the
 * part leaves out is the profile's. The face on the bed is not here: the part is turned before it is handed over.
 */
export function sliceOptions(print: PrintSettings | undefined, xy_mm?: number, filament?: FilamentSettings): string[] {
  const out: string[] = [];
  // The printer's setting for the material, over its filament profile: PrusaSlicer's own option for each.
  if (filament?.nozzle_c !== undefined) out.push('--temperature', String(filament.nozzle_c));
  if (filament?.first_layer_c !== undefined || filament?.nozzle_c !== undefined) out.push('--first-layer-temperature', String(filament.first_layer_c ?? filament.nozzle_c));
  if (filament?.bed_c !== undefined) out.push('--bed-temperature', String(filament.bed_c), '--first-layer-bed-temperature', String(filament.bed_c));
  if (filament?.flow !== undefined) out.push('--extrusion-multiplier', String(filament.flow));
  // The fan at that speed throughout, once it is on: its least and most the same.
  if (filament?.fan_pct !== undefined) out.push('--min-fan-speed', String(filament.fan_pct), '--max-fan-speed', String(filament.fan_pct));
  if (filament?.max_flow_mm3s !== undefined) out.push('--filament-max-volumetric-speed', String(filament.max_flow_mm3s));
  if (filament?.retract_mm !== undefined) out.push('--filament-retract-length', String(filament.retract_mm));
  if (print?.layer_mm !== undefined) out.push('--layer-height', String(print.layer_mm));
  if (print?.walls !== undefined) out.push('--perimeters', String(print.walls));
  if (print?.infill !== undefined) out.push('--fill-density', `${Math.round(print.infill * 100)}%`);
  // Each pattern is PrusaSlicer's word for it. A part printed solid is filled in straight lines: PrusaSlicer refuses the other patterns at 100 %.
  if (print?.infill !== undefined && print.infill >= 1) out.push('--fill-pattern', 'rectilinear');
  else if (print?.pattern) out.push('--fill-pattern', print.pattern);
  if (print?.supports === 'none') out.push('--no-support-material');
  if (print?.supports === 'bed') out.push('--support-material', '--support-material-auto', '--support-material-buildplate-only');
  if (print?.supports === 'everywhere') out.push('--support-material', '--support-material-auto', '--no-support-material-buildplate-only');
  if (print?.brim_mm !== undefined) out.push('--brim-width', String(print.brim_mm));
  if (xy_mm) out.push('--xy-size-compensation', String(xy_mm));
  return out;
}

/**
 * What a calibration comes to in a slicer that has a number for holes and one for outsides: each wall is moved by
 * half of what its diameter or its width is off, so both come out as measured.
 */
export interface TwoCompensation {
  /** Positive makes holes larger. */
  hole_mm?: number;
  /** Positive makes outsides larger. */
  contour_mm?: number;
}

/** `off` is what a calibration says: by how much holes and outsides come out small. */
export function twoCompensation(off: { hole_mm?: number; outside_mm?: number }): TwoCompensation {
  return {
    ...(off.hole_mm !== undefined ? { hole_mm: round2(off.hole_mm / 2) } : {}),
    ...(off.outside_mm !== undefined ? { contour_mm: round2(off.outside_mm / 2) } : {}),
  };
}

export function twoCompensationText(c: TwoCompensation, slicer = 'The slicer'): string {
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n} mm`;
  const parts = [...(c.hole_mm !== undefined ? [`X-Y hole compensation ${signed(c.hole_mm)}`] : []), ...(c.contour_mm !== undefined ? [`X-Y contour compensation ${signed(c.contour_mm)}`] : [])];
  return parts.length ? `${parts.join(', ')} — ${slicer} has a number for each, so both are met` : 'nothing to compensate';
}

/** What a calibration comes to, as a slicer is handed it: the one number, or the two. */
export interface Compensation extends TwoCompensation {
  xy_mm?: number;
}

// ───────────── what the slicer says back ─────────────

/** "45 => Making infill": how far PrusaSlicer is, as it prints it. */
export function progressOf(line: string): { share: number; text: string } | undefined {
  const m = /^\s*(\d{1,3}) => (.+?)\s*$/.exec(line);
  return m ? { share: Math.min(1, Number(m[1]) / 100), text: m[2].replace(/ to .*/, '') } : undefined;
}

/** "1d 2h 13m 10s" in seconds. */
export function parseDuration(text: string): number | undefined {
  const parts = [...text.matchAll(/(\d+)\s*([dhms])/g)];
  if (!parts.length) return undefined;
  const unit: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1 };
  return parts.reduce((sum, [, n, u]) => sum + Number(n) * unit[u], 0);
}

/** Seconds as a person reads a print time: "13 min", "2 h 13 min", "1 d 4 h". */
export function durationText(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

/** What a sliced file says of its job. A number PrusaSlicer did not write (no filament density: no grams) is absent. */
export interface SliceSummary {
  time_s?: number;
  filament_mm?: number;
  filament_cm3?: number;
  filament_g?: number;
}

/**
 * Read from the comments a slicer of this family writes into a G-code file: at its end, or — the time, in some —
 * at its beginning ("; model printing time: 42m 57s; total estimated time: 42m 59s").
 */
export function sliceSummary(gcodeEnds: string): SliceSummary {
  const gcodeTail = gcodeEnds;
  const value = (label: string): string | undefined => new RegExp(`^; ${label} = (.+)$`, 'm').exec(gcodeTail)?.[1].trim();
  const number = (label: string): number | undefined => {
    const n = Number(value(label)?.split(',')[0]);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const time = value('estimated printing time \\(normal mode\\)') ?? /^; .*total estimated time: ([^;\n]+)/m.exec(gcodeTail)?.[1].trim();
  const out: SliceSummary = {};
  const set = <K extends keyof SliceSummary>(key: K, n: number | undefined) => {
    if (n !== undefined) out[key] = n;
  };
  set('time_s', time ? parseDuration(time) : undefined);
  set('filament_mm', number('filament used \\[mm\\]'));
  set('filament_cm3', number('filament used \\[cm3\\]'));
  set('filament_g', number('filament used \\[g\\]') ?? number('total filament used \\[g\\]'));
  return out;
}

/** One sliced part, as the window and agents are told of it. */
export interface SliceResult extends SliceSummary {
  moduleId: string;
  /** The printer it was sliced for, and the profiles used. */
  machine: string;
  printer: string;
  print: string;
  filament: string;
  /** The G-code file, and when it was written (ISO date). */
  path: string;
  at: string;
  /** What the slice was made of — the part, its settings, the printer's setup — as one word: another word means it is out of date. */
  key: string;
  /** What was laid over the profiles, in the slicer's own words. */
  options: string[];
  /** What the slicer warned of. */
  warnings: string[];
  /** The slicer that made it, by its id; absent for PrusaSlicer. */
  core?: SlicerCore;
  /** A slicer that names bed plates: the plate the file is for — the one said to be on the printer, else the printer profile's own, else the first the filament is printed on. */
  plate?: string;
  /** The part's material as it was sliced: which spool, or which slot of an AMS, it is printed from. */
  material?: string;
  /** Sliced with a generic profile made from the machine's own numbers: for a printer without profiles of its maker. */
  generic?: boolean;
}

/** Whether a slicer is on this computer, and what installing it would fetch. */
export interface SlicerStatus {
  available: boolean;
  version?: string;
  /** True when it is the copy Robot Studio installed itself. */
  managed?: boolean;
  path?: string;
  /** What Install downloads, where this platform has a pinned build. */
  installable: { version: string; file: string; sizeBytes: number; source: string; licence: string } | null;
  installing: boolean;
  lastFailure?: string;
}

/** The slicers as the window and agents are told of them: whether each is there, and the parts sliced since the app started. */
export interface SlicerState {
  /** By slicer id: the app's own, and those the added add-ons bring. */
  cores: Record<SlicerCore, SlicerStatus>;
  slices: SliceResult[];
}
export const NO_SLICER: SlicerStatus = { available: false, installable: null, installing: false };

/** A printer profile of the slicer, with the bed it says the printer has. */
export interface SlicerPrinter {
  name: string;
  bed_mm?: [number, number];
  height_mm?: number;
}

/** The profiles that go with a printer profile: each print profile with the filament profiles it may be used with. */
export interface SlicerChoices {
  prints: { name: string; filaments: string[] }[];
}

/**
 * The filament profile most likely meant for a material, among the ones a printer may use: the maker-neutral one
 * ("Generic PETG …") first, then any that names the material. A suggestion for a person or an agent to confirm.
 */
export function suggestFilament(material: string, filaments: string[]): string | undefined {
  // Every word of the material's name counts ("Nylon PA12"); slicers file the rubbery plastics under "flex".
  const own = material.toLowerCase().split(/[^a-z0-9+]+/).filter((part) => part.length > 1);
  if (!own.length) return undefined;
  const words = [...own, ...(own.includes('tpu') || own.includes('tpe') ? ['flex'] : [])];
  const has = (name: string) => name.toLowerCase().split(/[^a-z0-9+]+/).some((part) => words.includes(part));
  return filaments.find((f) => /^generic /i.test(f) && has(f)) ?? filaments.find(has);
}

// ───────────── any printer: a generic profile ─────────────

/** The firmware a printer runs, which decides the dialect of G-code it is given. */
export type Firmware = 'marlin' | 'klipper' | 'reprapfirmware';
export const FIRMWARES: Record<Firmware, { label: string; flavor: string }> = {
  marlin: { label: 'Marlin', flavor: 'marlin2' },
  klipper: { label: 'Klipper', flavor: 'klipper' },
  reprapfirmware: { label: 'RepRapFirmware (Duet)', flavor: 'reprapfirmware' },
};

/** What is said of a preset in a bundle, but is no setting of it. */
const NOT_SETTINGS = new Set(['inherits', 'renamed_from', 'compatible_printers', 'compatible_printers_condition', 'compatible_prints', 'compatible_prints_condition']);

/** The sections of one kind in a vendor bundle: "[filament:Generic PETG]" → its keys as they are written. */
function sectionsOf(ini: string, kind: string): Map<string, [string, string][]> {
  const out = new Map<string, [string, string][]>();
  let current: [string, string][] | undefined;
  for (const raw of ini.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const head = /^\[(.+)\]$/.exec(line);
    if (head) {
      current = undefined;
      if (head[1].startsWith(`${kind}:`)) out.set(head[1].slice(kind.length + 1), (current = []));
      continue;
    }
    const at = line.indexOf('=');
    if (current && at > 0) current.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
  }
  return out;
}

/** The presets of one kind a person may choose in a bundle: not the hidden parents, written "*name*". */
export const presetNames = (ini: string, kind: 'filament' | 'print' | 'printer'): string[] => [...sectionsOf(ini, kind).keys()].filter((name) => !/^\*.*\*$/.test(name));

/**
 * A preset of a bundle with everything it inherits, as plain settings: what PrusaSlicer takes as a flat
 * configuration. Parents are laid down first, in the order they are named, and the preset's own keys last.
 */
export function flatPreset(ini: string, kind: 'filament' | 'print' | 'printer', name: string): Record<string, string> | undefined {
  const sections = sectionsOf(ini, kind);
  const build = (which: string, seen: string[]): Record<string, string> | undefined => {
    const own = sections.get(which);
    if (!own || seen.includes(which)) return undefined;
    const out: Record<string, string> = {};
    const parents = own.find(([key]) => key === 'inherits')?.[1] ?? '';
    for (const parent of parents.split(';').map((p) => p.trim()).filter(Boolean)) Object.assign(out, build(parent, [...seen, which]));
    for (const [key, value] of own) if (!NOT_SETTINGS.has(key)) out[key] = value;
    return out;
  };
  return build(name, []);
}

/** What a printer says of itself, for a generic profile: what it holds, its nozzle, its firmware, and its own start and end G-code when it has them. */
export interface GenericPrinter {
  name: string;
  size: readonly number[];
  nozzle_mm?: number;
  firmware?: Firmware;
  start_gcode?: string;
  end_gcode?: string;
}

/** G-code as one value of a configuration file: its lines joined by a backslash and an n. */
const oneLine = (gcode: string): string => gcode.replace(/\r/g, '').split('\n').map((line) => line.trimEnd()).join(String.fromCharCode(92) + 'n');

/**
 * A flat PrusaSlicer configuration for a printer PrusaSlicer has no profile of: its bed, height and nozzle as the
 * machine says them, the G-code dialect of its firmware, layers half the nozzle high, and a filament template of
 * PrusaSlicer's own for the material. Everything else is PrusaSlicer's default, which is a plain printer: it homes,
 * heats and prints. Good for any printer that takes standard G-code; tuned to none.
 */
export function genericConfig(printer: GenericPrinter, filament: Record<string, string>): string {
  const [x, y, z] = printer.size;
  const nozzle = printer.nozzle_mm ?? 0.4;
  const layer = Math.min(0.3, Math.round(nozzle * 50) / 100);
  const lines: [string, string][] = [
    ['printer_technology', 'FFF'],
    ['bed_shape', `0x0,${x}x0,${x}x${y},0x${y}`],
    ['max_print_height', String(z)],
    ['nozzle_diameter', String(nozzle)],
    ['gcode_flavor', FIRMWARES[printer.firmware ?? 'marlin'].flavor],
    ['layer_height', String(layer)],
    ['first_layer_height', String(layer)],
    ['binary_gcode', '0'],
    // PrusaSlicer adds the heating itself when the start G-code does not heat.
    ...(printer.start_gcode ? [['start_gcode', oneLine(printer.start_gcode)] as [string, string]] : []),
    ['end_gcode', oneLine(printer.end_gcode ?? 'M104 S0 ; nozzle off\nM140 S0 ; bed off\nG28 X0 ; home X\nM84 ; motors off')],
    ...Object.entries(filament),
  ];
  return `# Robot Studio: a generic profile for ${printer.name.replace(/[\r\n]/g, ' ')}, from its own numbers and a filament template of PrusaSlicer\n${lines.map(([key, value]) => `${key} = ${value}`).join('\n')}\n`;
}
