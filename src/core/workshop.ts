import { normalizeMaterialSettings, type MaterialSetting } from './materialSettings';
import { normalizePrinterLink, type PrinterLink } from './printerLink';
import { PRINT_DOWN, onBed } from './printing';
import type { Shop } from './shops';
import { FIRMWARES, bedPlates, normalizeSlicerSetup, type Firmware, type SlicerSetup } from './slicing';
import type { PrintDown } from './types';

/**
 * The person's workshop (brief 174): the machines made parts come off — a 3D printer, a laser, a mill, a lathe —
 * each with what it can hold and, for a printer, how its holes and outsides really come out in a material. It
 * belongs to this computer, not to a project: the same robot is made on another printer elsewhere. Pure: the
 * shape of a machine, whether a part fits it, and the arithmetic of a calibration.
 */

export type MachineKind = 'printer' | 'laser' | 'mill' | 'lathe';
export const MACHINE_KINDS: MachineKind[] = ['printer', 'laser', 'mill', 'lathe'];

/** What each kind of machine is, the shops it serves, and what `size` holds for it, in mm. */
export const MACHINE_INFO: Record<MachineKind, { label: string; shops: Shop[]; size: string[]; sizeHelp: string }> = {
  printer: { label: '3D printer', shops: ['3d-print'], size: ['Bed X', 'Bed Y', 'Height Z'], sizeHelp: 'its build volume' },
  laser: { label: 'Laser cutter', shops: ['laser-cut', 'sheet-metal'], size: ['Bed X', 'Bed Y', 'Thickest sheet'], sizeHelp: 'its bed, and the thickest sheet it cuts' },
  mill: { label: 'Milling machine', shops: ['cnc-mill', 'cnc'], size: ['Travel X', 'Travel Y', 'Travel Z'], sizeHelp: 'how far its axes travel' },
  lathe: { label: 'Lathe', shops: ['cnc-turn'], size: ['Swing Ø', 'Between centres'], sizeHelp: 'the largest diameter it turns, and the longest part' },
};

/** One size of a calibration: what was drawn, and what came off the machine. */
export interface CalibrationPoint {
  nominal: number;
  measured: number;
}

/**
 * How a machine's parts really come out in one material: holes and outside sizes as drawn and as measured.
 * "estimated" is a first guess (an agent's, from what is known of the machine); "measured" is the gauge,
 * printed and measured with a caliper.
 */
export interface Calibration {
  material: string;
  source: 'estimated' | 'measured';
  holes: CalibrationPoint[];
  outsides: CalibrationPoint[];
  note?: string;
  /** When it was entered (ISO date). */
  at?: string;
}

export interface Machine {
  /** Names it: lowercase letters, digits and "-". */
  id: string;
  name: string;
  kind: MachineKind;
  /** Its maker and model, as written on it. */
  model?: string;
  /** What it can hold, mm: see MACHINE_INFO[kind].size. */
  size: number[];
  /** A printer's nozzle. */
  nozzle_mm?: number;
  /** A laser's kerf: the width of its cut. */
  kerf_mm?: number;
  /** The materials it is set up for. */
  materials: string[];
  note?: string;
  calibrations: Calibration[];
  /** How it works each material (and sheet thickness): a printer's temperatures and print structure, a laser's power and speed, a mill's feeds (core/materialSettings.ts). */
  materialSettings?: MaterialSetting[];
  /** A printer's profiles in the slicer: what its parts are sliced with (core/slicing.ts). */
  slicer?: SlicerSetup;
  /** How a sliced file reaches a printer: a folder, or its address on the local network (core/printerLink.ts). */
  link?: PrinterLink;
  /** A printer's firmware: the dialect of G-code it is given when it is sliced for without its maker's profiles. Marlin when not said. */
  firmware?: Firmware;
  /** The bed plate that is on a printer, where the person said, in the words of a slicer that names plates: that slicer slices for it, and for no other. Not said, the studio takes the printer profile's own, else the first the filament is printed on. */
  plate?: string;
  /** A printer's own start and end G-code, as its maker or its owner gives them, for the same case. */
  start_gcode?: string;
  end_gcode?: string;
}

export interface Workshop {
  machines: Machine[];
  /** The machine a shop's parts are made on; a shop not named here takes the first machine that serves it. */
  chosen: Partial<Record<Shop, string>>;
}

export const EMPTY_WORKSHOP: Workshop = { machines: [], chosen: {} };
export const MACHINE_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const MAX_MACHINES = 24;

// ───────────── validation ─────────────

const text = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function normalizePoints(raw: unknown, what: string): CalibrationPoint[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 24) throw new Error(`${what} is a list of at most 24 sizes, each { nominal, measured } in mm.`);
  const points = raw.map((p) => {
    if (!positive(p?.nominal) || !positive(p?.measured)) throw new Error(`${what}: each size is { nominal, measured } in mm — what was drawn, and what the caliper reads.`);
    // A size that came out a quarter off is a typing mistake, not a printer.
    if (Math.abs(p.measured - p.nominal) > Math.max(1, p.nominal * 0.25)) throw new Error(`${what}: ${p.nominal} mm measured as ${p.measured} mm is too far off to be a calibration. Check the number.`);
    return { nominal: p.nominal, measured: p.measured };
  });
  const seen = new Set<number>();
  for (const p of points) {
    if (seen.has(p.nominal)) throw new Error(`${what}: ${p.nominal} mm is given twice.`);
    seen.add(p.nominal);
  }
  return points.sort((a, b) => a.nominal - b.nominal);
}

/** A calibration from untrusted input (the window's form, MCP, the file), validated as a whole. */
export function normalizeCalibration(raw: any): Calibration {
  const material = text(raw?.material, 40);
  if (!material) throw new Error('A calibration is for one material: name it ("PETG").');
  if (raw.source !== 'estimated' && raw.source !== 'measured') throw new Error('source is "measured" (the gauge was printed and measured) or "estimated" (a first guess, to be replaced by a measurement).');
  const holes = normalizePoints(raw.holes, 'holes');
  const outsides = normalizePoints(raw.outsides, 'outsides');
  if (!holes.length && !outsides.length) throw new Error('A calibration needs at least one size: holes, outsides, or both.');
  const note = text(raw.note, 200);
  const at = typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at)) ? raw.at : undefined;
  return { material, source: raw.source, holes, outsides, ...(note ? { note } : {}), ...(at ? { at } : {}) };
}

/** A machine from untrusted input, validated as a whole. Its calibrations are kept from `existing` unless given. */
export function normalizeMachine(raw: any, existing?: Machine, stored = false): Machine {
  const kind = (raw?.kind ?? existing?.kind) as MachineKind;
  const info = MACHINE_INFO[kind];
  if (!info) throw new Error(`kind is one of ${MACHINE_KINDS.join(', ')}.`);
  const name = text(raw.name ?? existing?.name, 60);
  if (!name) throw new Error('A machine needs a name: what the person calls it ("Prusa MK4", "The big laser").');
  const id = String(raw.id ?? existing?.id ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40));
  if (!MACHINE_ID.test(id)) throw new Error('id names the machine: 2–40 lowercase letters, digits or "-", e.g. "prusa-mk4".');
  const size = raw.size ?? existing?.size;
  if (!Array.isArray(size) || size.length !== info.size.length || !size.every(positive) || size.some((n: number) => n > 20000)) throw new Error(`size of a ${info.label.toLowerCase()} is [${info.size.join(', ')}] in mm: ${info.sizeHelp}.`);
  const out: Machine = { id, name, kind, size: [...size], materials: [], calibrations: existing?.calibrations ?? [] };
  const model = text(raw.model ?? existing?.model, 80);
  if (model) out.model = model;
  const nozzle = raw.nozzle_mm === null ? undefined : (raw.nozzle_mm ?? existing?.nozzle_mm);
  if (nozzle !== undefined) {
    if (kind !== 'printer') throw new Error('nozzle_mm belongs to a 3D printer.');
    if (!positive(nozzle) || nozzle > 2) throw new Error('nozzle_mm is the nozzle\'s diameter in mm, e.g. 0.4.');
    out.nozzle_mm = nozzle;
  }
  const kerf = raw.kerf_mm === null ? undefined : (raw.kerf_mm ?? existing?.kerf_mm);
  if (kerf !== undefined) {
    if (kind !== 'laser') throw new Error('kerf_mm belongs to a laser cutter.');
    if (!positive(kerf) || kerf > 3) throw new Error('kerf_mm is the width of the laser\'s cut in mm, e.g. 0.2.');
    out.kerf_mm = kerf;
  }
  const materials = raw.materials ?? existing?.materials ?? [];
  if (!Array.isArray(materials) || materials.length > 24) throw new Error('materials is a list of at most 24 names ("PETG", "Acrylic 3 mm").');
  out.materials = [...new Set(materials.map((m) => text(m, 40)).filter(Boolean))];
  const note = text(raw.note ?? existing?.note, 300);
  if (note) out.note = note;
  if (raw.calibrations !== undefined) {
    if (!Array.isArray(raw.calibrations) || raw.calibrations.length > 24) throw new Error('calibrations is a list of at most 24, one for each material.');
    out.calibrations = raw.calibrations.map(normalizeCalibration);
  }
  if (out.calibrations.length && kind !== 'printer') throw new Error('Only a 3D printer is calibrated by a gauge: a laser has its kerf, a mill and a lathe cut to size.');
  const settings = normalizeMaterialSettings(raw.materialSettings === undefined ? existing?.materialSettings : raw.materialSettings, kind);
  if (settings.length) out.materialSettings = settings;
  const slicer = raw.slicer === null ? undefined : (raw.slicer ?? existing?.slicer);
  if (slicer !== undefined) {
    if (kind !== 'printer') throw new Error('slicer belongs to a 3D printer: the profiles its parts are sliced with.');
    out.slicer = normalizeSlicerSetup(slicer);
  }
  const plate = raw.plate === null ? undefined : (raw.plate ?? existing?.plate);
  if (plate !== undefined) {
    const named = bedPlates().map((p) => p.name);
    // A plate read from the workshop's own file, or only carried over, is kept though the slicer that names it is not here.
    const kept = stored || raw.plate === undefined;
    if (kind !== 'printer' || typeof plate !== 'string' || !plate.trim() || plate.length > 40 || (!kept && !named.includes(plate))) throw new Error(named.length ? `plate is the bed plate on a 3D printer: one of ${named.join(', ')}.` : 'plate is the bed plate on a 3D printer, in the words of a slicer that names plates: none of the slicers on this computer does (OrcaSlicer does: it comes as an add-on — Settings → Add-ons, list_addons).');
    out.plate = plate;
  }
  const firmware = raw.firmware === null ? undefined : (raw.firmware ?? existing?.firmware);
  if (firmware !== undefined) {
    if (kind !== 'printer' || !(firmware in FIRMWARES)) throw new Error(`firmware is what a 3D printer runs: one of ${Object.keys(FIRMWARES).join(', ')}.`);
    out.firmware = firmware;
  }
  for (const key of ['start_gcode', 'end_gcode'] as const) {
    const gcode = raw[key] === null ? undefined : (raw[key] ?? existing?.[key]);
    if (gcode === undefined || String(gcode).trim() === '') continue;
    if (kind !== 'printer' || typeof gcode !== 'string' || gcode.length > 4000) throw new Error(`${key} is a 3D printer's own G-code, at most 4000 characters.`);
    out[key] = gcode;
  }
  const link = raw.link === null ? undefined : (raw.link ?? existing?.link);
  if (link !== undefined) {
    if (kind !== 'printer') throw new Error('link belongs to a 3D printer: how a sliced file reaches it.');
    // A link that is only carried over, or read from the workshop's own file, is kept though its add-on is not here.
    out.link = normalizePrinterLink(link, stored || raw.link === undefined);
  }
  return out;
}

/** A workshop as it is read from its file: the well-formed machines, and the choices that still name one. */
export function normalizeWorkshop(raw: any): Workshop {
  const machines: Machine[] = [];
  for (const m of Array.isArray(raw?.machines) ? raw.machines.slice(0, MAX_MACHINES) : []) {
    try {
      const machine = normalizeMachine(m, undefined, true);
      if (!machines.some((x) => x.id === machine.id)) machines.push(machine);
    } catch {
      /* a machine that is not one is left out; the rest of the workshop opens */
    }
  }
  const chosen: Workshop['chosen'] = {};
  for (const [shop, id] of Object.entries(raw?.chosen ?? {})) {
    const machine = machines.find((m) => m.id === id);
    if (machine && MACHINE_INFO[machine.kind].shops.includes(shop as Shop)) chosen[shop as Shop] = machine.id;
  }
  return { machines, chosen };
}

// ───────────── which machine, and whether a part fits it ─────────────

/** The machines that can make a shop's parts. */
export const machinesFor = (workshop: Workshop, shop: Shop): Machine[] => workshop.machines.filter((m) => MACHINE_INFO[m.kind].shops.includes(shop));

/** The machine a shop's parts are made on: the one chosen for it, else the first that serves it. */
export function machineFor(workshop: Workshop, shop: Shop): Machine | undefined {
  const all = machinesFor(workshop, shop);
  return all.find((m) => m.id === workshop.chosen[shop]) ?? all[0];
}

/** yes: it fits as it is usually made. upright: only standing on a smaller face. no: not at all. */
export interface Fit {
  fits: 'yes' | 'upright' | 'no';
  /** In words, when it is not a plain yes. */
  text?: string;
}

const mm = (n: number) => String(Math.round(n * 10) / 10);
const dims = (size: number[]) => size.map(mm).join(' × ');

/**
 * Whether a part of this box fits a machine. The box is turned only by quarter turns — a part laid across the
 * diagonal of a bed is not found — and nothing is known of clamps, skirts or a laser's margin: a part that only
 * just fits is still said to fit. A printed part that says which face lies on the bed (`down`, with `box` in the
 * part's own frame) is held to that: it fits as it is printed, or it does not.
 */
export function fitOf(box: readonly number[], machine: Machine, down?: PrintDown): Fit {
  const [a, b, c] = [...box].sort((x, y) => y - x); // longest first
  const [x, y, z] = machine.size;
  const on = (p: number, q: number) => (p <= x && q <= y) || (p <= y && q <= x);
  const part = `${dims([a, b, c])} mm`;
  if (machine.kind === 'printer' && down) {
    const [p, q, high] = onBed(box, down);
    if (on(p, q) && high <= z) return { fits: 'yes' };
    const other = (on(a, b) && c <= z) || (on(a, c) && b <= z) || (on(b, c) && a <= z);
    return { fits: 'no', text: `printed ${PRINT_DOWN[down]} it takes ${dims([p, q])} mm of the bed and stands ${mm(high)} mm high: more than ${machine.name} holds (${dims(machine.size)} mm). ${other ? 'It fits another way round: print it on another face, if it can be.' : 'It fits no way round: make it in two pieces, or on a larger machine.'}` };
  }
  if (machine.kind === 'lathe') {
    const [swing, length] = machine.size;
    if (a <= length && b <= swing) return { fits: 'yes' };
    return { fits: 'no', text: `${part} is more than ${machine.name} turns (Ø${mm(swing)} × ${mm(length)} mm).` };
  }
  if (machine.kind === 'laser') {
    if (!on(a, b)) return { fits: 'no', text: `${part} is larger than the ${dims([x, y])} mm bed of ${machine.name}.` };
    if (c > z) return { fits: 'no', text: `it is ${mm(c)} mm thick, and ${machine.name} cuts sheet up to ${mm(z)} mm.` };
    return { fits: 'yes' };
  }
  // Lying on its largest face: how a plate is printed, and how a block is clamped.
  if (on(a, b) && c <= z) return { fits: 'yes' };
  const stands = (on(a, c) && b <= z) || (on(b, c) && a <= z);
  if (!stands) return { fits: 'no', text: `${part} does not fit ${machine.name} (${dims(machine.size)} mm) any way round: make it in two pieces, or on a larger machine.` };
  if (machine.kind === 'mill') return { fits: 'yes' };
  return { fits: 'upright', text: `${part} fits ${machine.name} (${dims(machine.size)} mm) only standing on a smaller face, not lying flat: check that it can be printed that way.` };
}

// ───────────── calibration ─────────────

/** What a size of `nominal` comes out as, by the measured sizes around it: between two it is interpolated, beyond them the nearest holds. */
export function asMade(points: CalibrationPoint[], nominal: number): number | undefined {
  if (!points.length) return undefined;
  const off = (p: CalibrationPoint) => p.measured - p.nominal;
  const above = points.findIndex((p) => p.nominal >= nominal);
  if (above === 0) return nominal + off(points[0]);
  if (above < 0) return nominal + off(points[points.length - 1]);
  const [lo, hi] = [points[above - 1], points[above]];
  const share = (nominal - lo.nominal) / (hi.nominal - lo.nominal);
  return nominal + off(lo) + (off(hi) - off(lo)) * share;
}

const round2 = (n: number) => Math.round(n * 100) / 100 || 0;
const mean = (points: CalibrationPoint[]): number | undefined => (points.length ? round2(points.reduce((n, p) => n + (p.nominal - p.measured), 0) / points.length) : undefined);

/**
 * What to tell the slicer so that sizes come out as drawn: how much to open the holes, and how much to move the
 * outside walls (negative: inward). The mean over the measured sizes — a slicer takes one number for each.
 */
export function compensation(cal: Calibration): { hole_mm?: number; outside_mm?: number } {
  const hole = mean(cal.holes);
  const outside = mean(cal.outsides);
  return { ...(hole !== undefined ? { hole_mm: hole } : {}), ...(outside !== undefined ? { outside_mm: outside } : {}) };
}

/** The calibration of a machine for a material, by its name whatever its case. */
export const calibrationFor = (machine: Machine, material: string | undefined): Calibration | undefined => machine.calibrations.find((c) => c.material.toLowerCase() === material?.trim().toLowerCase());

/** A calibration in a sentence: "holes come out 0.18 mm small, outsides 0.05 mm large (measured)". */
export function calibrationText(cal: Calibration): string {
  const { hole_mm, outside_mm } = compensation(cal);
  const say = (what: string, by: number | undefined) => (by === undefined ? [] : [`${what} come out ${Math.abs(by).toFixed(2)} mm ${by === 0 ? 'off' : by > 0 ? 'small' : 'large'}`]);
  return `${[...say('holes', hole_mm), ...say('outsides', outside_mm)].join(', ')} (${cal.source})`;
}
