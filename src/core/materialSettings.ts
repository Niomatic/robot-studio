import { normalizePrint, printFacts } from './printing';
import type { PrintSettings } from './types';
import type { MachineKind } from './workshop';

/**
 * How a machine of the workshop works one material (brief 207): a printer's temperatures, flow, fan and retraction
 * for PETG and the print structure its parts start from; a laser's power, speed and passes for acrylic 3 mm — and
 * another for acrylic 6 mm —; a mill's and a lathe's feeds and speeds for aluminium. One setting for each material,
 * or for each material and sheet thickness where the thickness changes how it is cut. What each kind holds is the
 * table below, so a form, an agent and the validation all read the same fields. Pure.
 */

/** One number (or switch) a material setting holds. */
export interface MaterialField {
  key: string;
  label: string;
  /** Written after the number: "°C", "mm/s". Empty for a plain count. */
  unit: string;
  /** What it does, in a line. */
  what: string;
  min: number;
  max: number;
  integer?: boolean;
  /** On or off rather than a number. */
  flag?: boolean;
}

const field = (key: string, label: string, unit: string, what: string, min: number, max: number, more: Partial<MaterialField> = {}): MaterialField => ({ key, label, unit, what, min, max, ...more });
const flag = (key: string, label: string, what: string): MaterialField => ({ key, label, unit: '', what, min: 0, max: 1, flag: true });

/** What a setting of each kind of machine holds. A printer's go to its slicer; the others are what the person sets on the machine. */
export const MATERIAL_FIELDS: Record<MachineKind, MaterialField[]> = {
  printer: [
    field('nozzle_c', 'Nozzle', '°C', 'the hot end after the first layer', 150, 450, { integer: true }),
    field('first_layer_c', 'First layer', '°C', 'the hot end on the first layer; the nozzle temperature when left out', 150, 450, { integer: true }),
    field('bed_c', 'Bed', '°C', 'the bed, on every layer', 0, 150, { integer: true }),
    field('flow', 'Flow', '×', 'filament pushed relative to what the slicer works out: 0.95 is 5 % less', 0.7, 1.3),
    field('fan_pct', 'Cooling fan', '%', 'the part cooling fan once it is on', 0, 100, { integer: true }),
    field('max_flow_mm3s', 'Max flow', 'mm³/s', 'the most plastic the hot end melts in a second: printing slows to it', 0.5, 80),
    field('retract_mm', 'Retraction', 'mm', 'how far the filament is pulled back before a travel', 0, 15),
  ],
  laser: [
    field('power_pct', 'Power', '%', 'of the tube or diode', 1, 100),
    field('speed_mm_s', 'Speed', 'mm/s', 'along the cut', 0.1, 1000),
    field('passes', 'Passes', '', 'how many times each line is cut', 1, 30, { integer: true }),
    field('kerf_mm', 'Kerf', 'mm', 'the width of the cut in this material: replaces the machine\'s own', 0.01, 3),
    flag('air_assist', 'Air assist', 'air blown into the cut'),
  ],
  mill: [
    field('tool_mm', 'Cutter', 'mm', 'the diameter of the end mill these feeds are for', 0.1, 50),
    field('spindle_rpm', 'Spindle', 'rpm', 'how fast the cutter turns', 100, 60000, { integer: true }),
    field('feed_mm_min', 'Feed', 'mm/min', 'how fast it cuts sideways', 1, 30000),
    field('plunge_mm_min', 'Plunge', 'mm/min', 'how fast it goes down into the material', 1, 30000),
    field('stepdown_mm', 'Depth of cut', 'mm', 'how deep each pass goes', 0.01, 50),
    flag('coolant', 'Coolant', 'coolant or mist on the cut'),
  ],
  lathe: [
    field('spindle_rpm', 'Spindle', 'rpm', 'how fast the work turns', 10, 10000, { integer: true }),
    field('feed_mm_rev', 'Feed', 'mm/rev', 'how far the tool moves along each turn', 0.005, 2),
    field('depth_mm', 'Depth of cut', 'mm', 'how deep each pass goes, on the radius', 0.01, 10),
    flag('coolant', 'Coolant', 'coolant on the cut'),
  ],
};

/** Where a setting is for one thickness of the material: a laser cuts 3 mm and 6 mm acrylic differently, a mill plate stock of a thickness. */
export const BY_THICKNESS: MachineKind[] = ['laser', 'mill'];

/** The settings a printer's slicer is told for a material, in no slicer's words: each slicer says them in its own. */
export interface FilamentSettings {
  nozzle_c?: number;
  first_layer_c?: number;
  bed_c?: number;
  flow?: number;
  fan_pct?: number;
  max_flow_mm3s?: number;
  retract_mm?: number;
}

/**
 * One material on one machine. "estimated" is a first setting from what is known (the maker's table, the material's
 * data sheet, an agent's research); "tested" means it was run on this machine and the parts came out right.
 */
export interface MaterialSetting {
  material: string;
  /** The sheet or plate it is for, mm (a laser, a mill); absent: every thickness of the material. */
  thickness_mm?: number;
  source: 'estimated' | 'tested';
  values: Record<string, number | boolean>;
  /** A printer: the print structure every part of this material starts from — layers, walls, infill, supports. A part's own settings lie over it. */
  print?: PrintSettings;
  /** A printer: a print profile of its slicer for this material, instead of the printer's own (a slower one for a flexible filament). */
  print_profile?: string;
  note?: string;
  /** When it was entered (ISO date). */
  at?: string;
}

export const MAX_MATERIAL_SETTINGS = 48;
const PROFILE_NAME = /^[^\x00-\x1f"<>|]{1,120}$/;

const text = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);
const same = (a: number | undefined, b: number | undefined): boolean => (a === undefined) === (b === undefined) && (a === undefined || Math.abs(a - b!) < 0.05);

/** A material setting from untrusted input (the window's form, MCP, the workshop's file), validated as a whole for a kind of machine. */
export function normalizeMaterialSetting(raw: any, kind: MachineKind): MaterialSetting {
  if (!raw || typeof raw !== 'object') throw new Error('A material setting is { material, source, values, … }.');
  const material = text(raw.material, 40);
  if (!material) throw new Error('A material setting is for one material: name it as the parts name theirs ("PETG", "Acrylic").');
  if (raw.source !== 'estimated' && raw.source !== 'tested') throw new Error('source is "estimated" (from the maker\'s table or what is known of the material) or "tested" (run on this machine, and the parts came out right).');
  const fields = MATERIAL_FIELDS[kind];
  const out: MaterialSetting = { material, source: raw.source, values: {} };
  if (raw.thickness_mm !== undefined && raw.thickness_mm !== null) {
    if (!BY_THICKNESS.includes(kind)) throw new Error(`thickness_mm belongs to a laser's or a mill's setting: one for each thickness of sheet or plate. A ${kind}'s setting is for the material.`);
    if (typeof raw.thickness_mm !== 'number' || !(raw.thickness_mm > 0) || raw.thickness_mm > 200) throw new Error('thickness_mm is the sheet\'s or plate\'s thickness in mm, e.g. 3.');
    out.thickness_mm = raw.thickness_mm;
  }
  const values = raw.values ?? {};
  if (typeof values !== 'object' || Array.isArray(values)) throw new Error(`values is an object of numbers: ${fields.map((f) => f.key).join(', ')}.`);
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    const f = fields.find((x) => x.key === key);
    if (!f) throw new Error(`A ${kind}'s material setting has no "${key}": it holds ${fields.map((x) => `${x.key}${x.unit ? ` (${x.unit})` : ''}`).join(', ')}.`);
    if (f.flag) {
      if (typeof value !== 'boolean') throw new Error(`${key} is true or false: ${f.what}.`);
    } else if (typeof value !== 'number' || !Number.isFinite(value) || value < f.min || value > f.max || (f.integer && !Number.isInteger(value))) {
      throw new Error(`${key} is ${f.integer ? 'a whole number' : 'a number'} from ${f.min} to ${f.max}${f.unit ? ` ${f.unit}` : ''}: ${f.what}.`);
    }
    out.values[key] = value;
  }
  if (raw.print !== undefined && raw.print !== null) {
    if (kind !== 'printer') throw new Error('print belongs to a 3D printer\'s material setting: the structure its parts are printed with.');
    const print = normalizePrint(raw.print);
    if (print.down) throw new Error('print.down is each part\'s own: which face lies on the bed depends on its shape, not its material.');
    if (Object.keys(print).length) out.print = print;
  }
  if (raw.print_profile !== undefined && raw.print_profile !== null && String(raw.print_profile).trim() !== '') {
    if (kind !== 'printer') throw new Error('print_profile belongs to a 3D printer: a print profile of its slicer.');
    const name = String(raw.print_profile).trim();
    if (!PROFILE_NAME.test(name)) throw new Error('print_profile is the name of a print profile of the printer\'s slicer, as list_slicer_profiles gives it.');
    out.print_profile = name;
  }
  if (!Object.keys(out.values).length && !out.print && !out.print_profile) throw new Error(`A material setting says something: ${fields.map((f) => f.key).join(', ')}${kind === 'printer' ? ', or print / print_profile' : ''}.`);
  const note = text(raw.note, 300);
  if (note) out.note = note;
  if (typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at))) out.at = raw.at;
  return out;
}

/** A machine's settings from untrusted input: each validated, one for each material and thickness. */
export function normalizeMaterialSettings(raw: unknown, kind: MachineKind): MaterialSetting[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_MATERIAL_SETTINGS) throw new Error(`material settings are a list of at most ${MAX_MATERIAL_SETTINGS}.`);
  const out: MaterialSetting[] = [];
  for (const one of raw.map((r) => normalizeMaterialSetting(r, kind))) {
    if (out.some((o) => sameSlot(o, one))) throw new Error(`${slotText(one)} is given twice.`);
    out.push(one);
  }
  return out;
}

/** Whether two settings are for the same material (whatever its case) and thickness. */
export const sameSlot = (a: Pick<MaterialSetting, 'material' | 'thickness_mm'>, b: Pick<MaterialSetting, 'material' | 'thickness_mm'>): boolean => a.material.toLowerCase() === b.material.toLowerCase() && same(a.thickness_mm, b.thickness_mm);

/** "Acrylic 3 mm", "PETG". */
export const slotText = (s: Pick<MaterialSetting, 'material' | 'thickness_mm'>): string => `${s.material}${s.thickness_mm !== undefined ? ` ${s.thickness_mm} mm` : ''}`;

/**
 * The setting a part of this material (and sheet thickness) is made with: the one for its thickness, else the one for
 * the material as a whole. A part whose thickness is not known takes only the one for the material.
 */
export function materialSettingFor(settings: readonly MaterialSetting[] | undefined, material: string | undefined, thickness_mm?: number): MaterialSetting | undefined {
  const wanted = material?.trim().toLowerCase();
  if (!wanted || !settings?.length) return undefined;
  const mine = settings.filter((s) => s.material.toLowerCase() === wanted);
  return (thickness_mm !== undefined ? mine.find((s) => s.thickness_mm !== undefined && same(s.thickness_mm, thickness_mm)) : undefined) ?? mine.find((s) => s.thickness_mm === undefined);
}

/** A printer's setting as its slicer is told it: the temperatures, flow, fan and retraction it names. */
export function filamentSettings(setting: MaterialSetting | undefined): FilamentSettings | undefined {
  if (!setting) return undefined;
  const out: FilamentSettings = {};
  for (const key of ['nozzle_c', 'first_layer_c', 'bed_c', 'flow', 'fan_pct', 'max_flow_mm3s', 'retract_mm'] as const) {
    const v = setting.values[key];
    if (typeof v === 'number') out[key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

const number = (n: number): string => String(Math.round(n * 1000) / 1000);

/** The values in a few words: "245 °C nozzle · 80 °C bed · flow 0.95", "80 % power · 15 mm/s · 2 passes · air assist". */
export function materialValuesText(kind: MachineKind, setting: Pick<MaterialSetting, 'values' | 'print' | 'print_profile'>): string {
  const words = MATERIAL_FIELDS[kind].flatMap((f) => {
    const v = setting.values[f.key];
    if (v === undefined) return [];
    if (f.flag) return v ? [f.label.toLowerCase()] : [`no ${f.label.toLowerCase()}`];
    if (f.key === 'flow') return [`flow ${number(v as number)}`];
    if (f.key === 'passes') return [`${v} ${v === 1 ? 'pass' : 'passes'}`];
    if (f.key === 'tool_mm') return [`Ø${number(v as number)} mm cutter`];
    // A speed says what it is by its unit.
    const label = f.key === 'speed_mm_s' || f.key === 'spindle_rpm' ? '' : ` ${f.key === 'fan_pct' ? 'fan' : f.label.toLowerCase()}`;
    return [`${number(v as number)} ${f.unit}${label}`];
  });
  return [...words, ...(setting.print ? printFacts(setting.print) : []), ...(setting.print_profile ? [`print profile "${setting.print_profile}"`] : [])].join(' · ');
}

/** A setting in a sentence: "PETG: 245 °C nozzle · 80 °C bed (tested)". */
export const materialSettingText = (kind: MachineKind, s: MaterialSetting): string => `${slotText(s)}: ${materialValuesText(kind, s)} (${s.source})`;
