import { child, children, isList, numbersOf, property, type Sx } from './kicadSexpr';
import type { PcbFootprint, PcbFootprintHole, PcbFootprintPad } from './pcbFootprint';
import { SEAT_PORT } from './mate';
import type { Category, ModuleDef, PinDef, PinKind } from './types';
import type { SchematicSymbolKind } from './symbols';

/**
 * A symbol of KiCad's libraries made into a part of this project (brief 166, S3d): its pins with their numbers, names and
 * electrical kinds, on the sides its drawing puts them and in that order; what it is (its description, keywords, datasheet);
 * and, given a footprint of KiCad's footprint libraries, that footprint as this project's pads. Pure: the server reads the files.
 */

export interface KicadPin { number: string; name: string; type: string; unit: number; side: 'left' | 'right' | 'top' | 'bottom'; x: number; y: number; hidden: boolean }
export interface KicadSymbol {
  library: string; name: string;
  reference: string; value: string; footprint: string; datasheet: string; description: string; keywords: string; filters: string[];
  units: number; pins: KicadPin[];
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** A pin name as people write it: KiCad's ~{X} overbar written /X, "~" alone and "" are no name. */
export const pinName = (raw: string): string => raw === '~' ? '' : raw.replace(/~\{([^}]*)\}/g, '/$1').replace(/[{}]/g, '').trim();

/** Where a pin stands by the way KiCad draws it: an angle of 0 points it right, so it stands on the left of the body. */
const sideOf = (angle: number): KicadPin['side'] => ({ 0: 'left', 90: 'bottom', 180: 'right', 270: 'top' } as const)[(((Math.round(angle) % 360) + 360) % 360) as 0 | 90 | 180 | 270] ?? 'left';

/** The symbols of a library file by name, the parent a derived symbol "extends" resolved. */
export function kicadSymbol(library: Sx[], libraryName: string, name: string): KicadSymbol {
  const root = library.find((item): item is Sx[] => isList(item) && item[0] === 'kicad_symbol_lib');
  if (!root) throw new Error(`${libraryName} is not a KiCad symbol library.`);
  const byName = new Map(children(root, 'symbol').map((symbol) => [symbol[1] as string, symbol]));
  const own = byName.get(name);
  if (!own) throw new Error(`${libraryName} has no symbol ${name}.`);
  // A derived symbol takes its parent's drawing and pins, and its own properties over the parent's.
  const parentName = child(own, 'extends')?.[1] as string | undefined;
  const parent = parentName ? byName.get(parentName) : undefined;
  if (parentName && !parent) throw new Error(`${libraryName}:${name} extends ${parentName}, which the library does not hold.`);
  const drawing = parent ?? own, base = parentName ?? name;
  const prop = (key: string) => property(own, key) ?? (parent ? property(parent, key) : undefined) ?? '';
  const pins: KicadPin[] = [];
  let units = 1;
  for (const unit of children(drawing, 'symbol')) {
    const match = /_(\d+)_(\d+)$/.exec(String(unit[1]));
    // A schematic's own copy names its symbol Library:Name and the units Name_1_1.
    if (!match || ![base, base.slice(base.lastIndexOf(':') + 1)].some((prefix) => String(unit[1]).startsWith(`${prefix}_`))) continue;
    const [u, style] = [Number(match[1]), Number(match[2])];
    // Style 2 is the De Morgan drawing of the same pins: the normal one is read.
    if (style > 1) continue;
    units = Math.max(units, u);
    for (const pin of children(unit, 'pin')) {
      const at = numbersOf(pin, 'at') ?? [0, 0, 0];
      const number = String(child(pin, 'number')?.[1] ?? ''), raw = String(child(pin, 'name')?.[1] ?? '');
      const hidden = pin.includes('hide') || child(pin, 'hide')?.[1] === 'yes';
      pins.push({ number, name: pinName(raw), type: String(pin[1]), unit: u, side: sideOf(at[2] ?? 0), x: at[0], y: at[1], hidden });
    }
  }
  const filters = prop('ki_fp_filters').split(/\s+/).filter(Boolean);
  return { library: libraryName, name, reference: prop('Reference') || 'U', value: prop('Value') || name, footprint: prop('Footprint'), datasheet: prop('Datasheet'), description: prop('Description'), keywords: prop('ki_keywords'), filters, units, pins };
}

/** KiCad's electrical type as this project's kind of pin; a power input named as a ground is a ground. */
export function pinKind(type: string, name: string): PinKind {
  if (type === 'power_in') return /^(A|D|P)?GND|^VSS|^0V$/i.test(name) ? 'ground' : 'power_in';
  if (type === 'power_out') return 'power_out';
  if (type === 'input') return 'input';
  if (type === 'output' || type === 'open_collector' || type === 'open_emitter') return 'output';
  if (type === 'bidirectional' || type === 'tri_state') return 'io';
  return 'passive';
}

/** What kind of part a library holds, by its name: KiCad's libraries are named by what they hold. */
export function categoryOf(library: string): Category {
  if (/^MCU|^CPU|^Processor|^FPGA|^CPLD/i.test(library)) return 'controller';
  if (/^Driver/i.test(library)) return 'driver';
  if (/^Sensor/i.test(library)) return 'sensor';
  if (/^Regulator|^Power|^Battery|^Converter/i.test(library)) return 'power';
  if (/^Connector/i.test(library)) return 'connector';
  if (/^RF|^Interface|^Isolator/i.test(library)) return 'comms';
  if (/^Display/i.test(library)) return 'display';
  if (/^Device$|^Diode|^LED|^Transistor|^Inductor|^Filter|^Fuse|^Jumper|^Switch|^Relay|^Crystal|^Oscillator/i.test(library)) return 'passive';
  return 'custom';
}

/** The standard symbol a two-pin part of KiCad's Device library is, drawn as the studio draws it. */
const STANDARD: Record<string, SchematicSymbolKind> = { R: 'resistor', R_Small: 'resistor', R_US: 'resistor', C: 'capacitor', C_Small: 'capacitor', C_Polarized: 'capacitor-polarized', C_Polarized_Small: 'capacitor-polarized', CP: 'capacitor-polarized', CP_Small: 'capacitor-polarized', L: 'inductor', L_Small: 'inductor' };

const safePinId = (number: string, used: Set<string>): string => {
  let id = number.replace(/[^A-Za-z0-9_+\-]/g, '_') || 'P';
  if (used.has(id)) { let k = 2; while (used.has(`${id}_${k}`)) k++; id = `${id}_${k}`; }
  used.add(id);
  return id;
};

/**
 * Every pin of a symbol once (a pin KiCad stacks is one), in the order its box draws them — each side as the drawing reads it, left
 * and right from the top down, top and bottom from the left, unit by unit — with the id it has as a pin of the module.
 */
export function kicadPins(symbol: KicadSymbol): { pin: KicadPin; id: string }[] {
  const used = new Set<string>(), seen = new Set<string>();
  const kept = symbol.pins.filter((pin) => (seen.has(pin.number) ? false : (seen.add(pin.number), true)));
  return [...kept].sort((a, b) => a.unit - b.unit || (a.side === 'top' || a.side === 'bottom' ? a.x - b.x : b.y - a.y)).map((pin) => ({ pin, id: safePinId(pin.number, used) }));
}

/** A module id for a KiCad symbol: kicad.<library>.<symbol>, lowercase, at most 80 characters. */
export const kicadModuleId = (library: string, name: string, footprint?: string): string =>
  `kicad.${library}.${name}${footprint ? `.${footprint.split(':').pop()}` : ''}`.toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 80);

/**
 * A footprint's pads joined to the pins of their numbers (`byNumber`: a pad's number → the pin's id): a pad with no pin of its
 * number (a mounting tab) is left out, a pin with no pad (one the package does not bring out) is said to have none.
 */
export function joinPads(footprint: PcbFootprint, byNumber: Map<string, string>, pinIds: string[]): PcbFootprint {
  const joined = (footprint.pads ?? []).filter((pad) => byNumber.has(pad.pinId)).map((pad) => ({ ...pad, pinId: byNumber.get(pad.pinId)! }));
  const padded = new Set(joined.map((pad) => pad.pinId));
  const bare = pinIds.filter((id) => !padded.has(id));
  const { offboardPins: _old, ...rest } = footprint;
  return { ...rest, pads: joined, ...(bare.length ? { offboardPins: bare } : {}) };
}

/**
 * The symbol as a module of this project: every pin once (a pin KiCad repeats, stacked, is one), each on the side its drawing
 * gives it, in the order it reads there; a symbol of several units is one box whose pins say their unit (A, B …). A footprint,
 * when given, carries the pads; the 3D body is a plain block of the footprint's size.
 */
export function kicadModule(symbol: KicadSymbol, footprint?: { name: string; footprint: PcbFootprint; mount: 'smd' | 'tht' }, options: { standardByName?: boolean } = {}): ModuleDef {
  const listed = kicadPins(symbol), ordered = listed.map((item) => item.pin), kept = ordered;
  const ids = new Map(listed.map((item) => [item.pin, item.id]));
  const several = symbol.units > 1;
  // A unit of supplies alone (an op-amp's V+ and V−) is shared by the others: its pins say no letter.
  const supplies = new Set([...new Set(kept.map((pin) => pin.unit))].filter((unit) => kept.filter((pin) => pin.unit === unit).every((pin) => pin.type === 'power_in')));
  const named = (pin: KicadPin) => {
    const base = pin.name || pin.number;
    return several && pin.unit > 0 && !supplies.has(pin.unit) ? `${base} ${String.fromCharCode(64 + pin.unit)}` : base;
  };
  const pads = new Map((footprint?.footprint.pads ?? []).map((pad) => [pad.number, pad]));
  const pins: PinDef[] = ordered.map((pin) => {
    const pad = pads.get(pin.number);
    // Each pin in its unit (brief 166, S3g): KiCad's unit 0 is common to all, drawn with the first.
    return { id: ids.get(pin)!, name: named(pin), kind: pinKind(pin.type, pin.name), side: pin.side, ...(pad ? { pos: pad.at } : {}), ...(several && pin.unit > 1 ? { unit: pin.unit } : {}) };
  });
  // A schematic's own copy of a resistor or capacitor may live in its project's library: its name says what it is.
  const standard = symbol.library === 'Device' || options.standardByName ? STANDARD[symbol.name] : undefined;
  const width = footprint?.footprint.width ?? 5, height = footprint?.footprint.height ?? 5, tall = footprint?.mount === 'tht' ? 3 : 1.2;
  const fp = footprint && joinPads(footprint.footprint, new Map(kept.map((pin) => [pin.number, ids.get(pin)!])), pins.map((pin) => pin.id));
  const words = [symbol.description, symbol.keywords && `Keywords: ${symbol.keywords}.`, symbol.datasheet && symbol.datasheet !== '~' ? `Datasheet: ${symbol.datasheet}` : ''].filter(Boolean).join(' ');
  return {
    id: kicadModuleId(symbol.library, symbol.name, footprint?.name),
    name: footprint ? `${symbol.name} · ${footprint.name}` : symbol.name,
    domain: 'electronic',
    category: categoryOf(symbol.library),
    subcategory: symbol.library.replace(/_/g, ' '),
    description: `${words || symbol.name} From KiCad's symbol library ${symbol.library}:${symbol.name}${footprint ? ` with its footprint ${footprint.name}` : ', with no footprint chosen'}.`.slice(0, 2000),
    refPrefix: /^[A-Z]{1,4}$/.test(symbol.reference) ? symbol.reference : 'U',
    electricalRole: 'component',
    specs: { kicad_symbol: `${symbol.library}:${symbol.name}`, ...(footprint ? { kicad_footprint: footprint.name } : {}), ...(several ? { units: symbol.units } : {}) },
    geometry: { primitives: [{ shape: { type: 'box', size: [width, height, tall] }, position: [0, 0, tall / 2], color: '#2b2b2b', material: 'plastic' }] },
    pins: standard && pins.length === 2 ? pins.map((pin) => ({ ...pin, side: undefined })) : pins,
    ...(standard && pins.length === 2 ? { schematicSymbol: { kind: standard, value: symbol.value } } : { schematicPinOrder: pins.map((pin) => pin.id) }),
    // Its units are its sub-components, lettered as KiCad letters them: one part, one footprint, drawn in several boxes.
    ...(several && !standard ? { units: Array.from({ length: symbol.units }, (_, i) => String.fromCharCode(65 + i)) } : {}),
    ...(fp ? { footprint: fp } : {}),
    ports: [SEAT_PORT],
  };
}

/**
 * A footprint of KiCad's footprint libraries as this project's pads (+Y up, mm, about the middle of its courtyard): pads of any
 * number, rectangles, rounded rectangles, circles and ovals, square or turned a quarter; holes without copper as holes. A pad of
 * another shape, turned by another angle or with a slot is refused with its reason — never drawn as something it is not.
 */
export function kicadFootprint(file: Sx[], name: string): { name: string; footprint: PcbFootprint; mount: 'smd' | 'tht'; warnings: string[] } {
  const fp = file.find((item): item is Sx[] => isList(item) && item[0] === 'footprint');
  if (!fp) throw new Error(`${name} is not a KiCad footprint.`);
  const warnings: string[] = [];
  const raw: { number: string; at: number[]; size: number[]; drill: number; shape: PcbFootprintPad['shape']; corner?: number }[] = [];
  const holes: PcbFootprintHole[] = [];
  let unnumbered = 0;
  for (const pad of children(fp, 'pad')) {
    const [, number, type, shape] = pad.map(String);
    const at = numbersOf(pad, 'at') ?? [0, 0, 0], size = numbersOf(pad, 'size') ?? [0, 0], drill = child(pad, 'drill');
    if (type === 'np_thru_hole') { holes.push({ id: `H${holes.length + 1}`, at: [at[0], at[1]], diameter: Number(drill?.[1] ?? size[0]) }); continue; }
    if (type !== 'smd' && type !== 'thru_hole') { warnings.push(`pad ${number} is ${type}: left out`); continue; }
    // A pad with no number joins nothing: a paste or thermal window, not a terminal.
    if (!number) { unnumbered++; continue; }
    if (!['roundrect', 'rect', 'circle', 'oval'].includes(shape)) throw new Error(`${name}: pad ${number} is ${shape}, a shape this project does not draw.`);
    const turn = (((at[2] ?? 0) % 360) + 360) % 360;
    if (turn % 90 !== 0) throw new Error(`${name}: pad ${number} is turned by ${at[2]}°.`);
    if (drill && (drill.includes('oval') || child(drill, 'offset'))) throw new Error(`${name}: pad ${number} has a slotted or offset drill.`);
    const across = turn % 180 === 90 ? [size[1], size[0]] : [size[0], size[1]];
    raw.push({ number, at, size: across, drill: type === 'smd' ? 0 : Number(drill?.[1] ?? 0), shape: shape === 'roundrect' ? 'rect' : shape as PcbFootprintPad['shape'], ...(shape === 'roundrect' ? { corner: Number(numbersOf(pad, 'roundrect_rratio')?.[0] ?? .25) } : {}) });
  }
  if (unnumbered) warnings.push(`${unnumbered} pad${unnumbered > 1 ? 's' : ''} without a number (paste or thermal windows): left out`);
  if (!raw.length) throw new Error(`${name} has no pad to solder.`);
  // The courtyard's box, else the pads': its middle is the part's origin, as for every part of this project.
  const court = children(fp, 'fp_line').concat(children(fp, 'fp_rect'), children(fp, 'fp_poly')).filter((item) => child(item, 'layer')?.[1] === 'F.CrtYd');
  const points = court.flatMap((item) => [numbersOf(item, 'start'), numbersOf(item, 'end'), ...children(child(item, 'pts') ?? [], 'xy').map((xy) => xy.slice(1).map(Number))]).filter((p): p is number[] => !!p && p.length >= 2);
  const box = points.length
    ? [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))]
    : [Math.min(...raw.map((p) => p.at[0] - p.size[0] / 2)) - .5, Math.min(...raw.map((p) => p.at[1] - p.size[1] / 2)) - .5, Math.max(...raw.map((p) => p.at[0] + p.size[0] / 2)) + .5, Math.max(...raw.map((p) => p.at[1] + p.size[1] / 2)) + .5];
  const origin = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const local = (x: number, y: number): [number, number] => [r4(x - origin[0]), r4(origin[1] - y)];
  // Pads of one number (an exposed pad in pieces) are one terminal: each keeps a number of its own.
  const count = new Map<string, number>();
  const pads: PcbFootprintPad[] = raw.map((pad) => {
    const k = (count.get(pad.number) ?? 0) + 1;
    count.set(pad.number, k);
    const number = (k === 1 ? pad.number : `${pad.number}_${k}`).replace(/[^A-Za-z0-9_.-]/g, '_');
    return { number, pinId: pad.number, at: local(pad.at[0], pad.at[1]), size: [r4(pad.size[0]), r4(pad.size[1])], drill: pad.drill, shape: pad.shape, ...(pad.corner !== undefined ? { corner: Math.min(.5, pad.corner) } : {}) };
  });
  const courtyard: [number, number][] = [local(box[0], box[1]), local(box[2], box[1]), local(box[2], box[3]), local(box[0], box[3])];
  const mount = child(fp, 'attr')?.[1] === 'smd' || raw.every((pad) => pad.drill === 0) ? 'smd' : 'tht';
  return {
    name, mount, warnings,
    footprint: {
      width: r4(box[2] - box[0]), height: r4(box[3] - box[1]),
      name: name.replace(/[^A-Za-z0-9_-]/g, '_').replace(/^[^A-Za-z]+/, 'F').slice(0, 96),
      pads, courtyard,
      ...(holes.length ? { holes: holes.map((hole) => ({ ...hole, at: local(hole.at[0], hole.at[1]) })) } : {}),
    },
  };
}

/**
 * Which of a symbol's footprint filters a footprint's name fits first (KiCad's globs: * any run, ? one character; any case): its
 * index, -1 for none, 0 when the symbol has no filters. KiCad lists a symbol's filters likeliest first.
 */
export function filterMatcher(filters: string[]): (name: string) => number {
  const patterns = filters.map((filter) => new RegExp(`^${filter.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i'));
  return (name) => patterns.length ? patterns.findIndex((pattern) => pattern.test(name)) : 0;
}

/** Whether a footprint's name fits one of a symbol's footprint filters. */
export const matchesFilter = (name: string, filters: string[]): boolean => filterMatcher(filters)(name) >= 0;

/**
 * The footprints a symbol's filters allow, likeliest first: by the filter they fit (KiCad lists them so), then one named with
 * as many pins as the symbol has ("SOIC-8" for 8), then the plainest — the shortest name.
 */
export function rankFootprints(all: Iterable<[string, string[]]>, filters: string[], pins: number): string[] {
  if (!filters.length) return [];
  const rank = filterMatcher(filters), count = new RegExp(`[-_x]${pins}(?![0-9])`);
  const fits: { id: string; filter: number; pins: number }[] = [];
  for (const [library, names] of all) for (const name of names) {
    const filter = rank(name);
    if (filter >= 0) fits.push({ id: `${library}:${name}`, filter, pins: count.test(name) ? 0 : 1 });
  }
  return fits.sort((a, b) => a.filter - b.filter || a.pins - b.pins || a.id.length - b.id.length || a.id.localeCompare(b.id)).map((fit) => fit.id);
}
