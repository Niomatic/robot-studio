import { COLOR, cyl, extrude, hexPoints, tube } from '../catalog/helpers';
import { parseThread } from '../drawing/thread';
import type { MechPort, ModuleDef, Primitive, SpecValue } from '../types';
import './builtin';
import { HAS_LENGTH, THREADED, keyDiameter, type FastenerColumn, type FastenerFamily, type FastenerType, type ThreadFacts } from './fastenerData';
import { libraryPackages, libraryRevision } from './packages';

/**
 * Fasteners as parts (brief 148, roadmap item 20). Every row of every family of the library
 * packages in effect is a part — a screw or a pin once for each standard length of its size. Its
 * id says what it is ("fastener.screw.shcs-m3x10", "fastener.nut.hex-m3", "fastener.ring.ext-20"),
 * so a fastener is found by its standard and its size. Nothing lists them: they are all made —
 * a few thousand small objects — the first time one is asked for.
 */

export interface FastenerPart {
  def: ModuleDef;
  family: FastenerFamily;
  type: FastenerType;
  /** As it is ordered: "ISO 4762 M3×10", "ISO 4032 M3", "DIN 471 20×1.2", "ISO 8734 6×30". */
  designation: string;
  /** Its size as it is typed: "M3x10", "M3", "20", "6x30". */
  size: string;
  /** Thread, shaft, bore or pin diameter in mm. */
  d: number;
  /** Nominal length in mm, for what has one. */
  length?: number;
}

/** Corners of a hexagon over its flats. */
const CORNERS = 1 / Math.cos(Math.PI / 6);
/** Steel, g per mm³. */
const STEEL = 7.85e-3;

const round = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
/** A mass as the catalogue has always listed it: to a tenth of a gram, the smallest parts to a hundredth. */
const grams = (value: number, digits = 1) => round(value, value < 0.1 ? 2 : digits);

interface Sizes {
  d: number;
  /** Nominal length; 0 for what has none. */
  L: number;
  family: FastenerFamily;
  at(column: FastenerColumn): number | undefined;
}

/** The hole in a head or a set screw that takes the key: drawn round, as wide as the hexagon's corners. */
const recess = (s: number, within: number) => round(Math.min((s * CORNERS) / 2, within * 0.8), 3);

function shape(type: FastenerType, z: Sizes): { primitives: Primitive[]; ports: MechPort[]; mass: number } {
  const { d, L, at } = z;
  const shankPort = (note: string): MechPort => ({ id: 'shank', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, -1], diameter: d, length: L, note });
  const shank = (from: number) => cyl(d / 2, L - from, [0, 0, -from - (L - from) / 2], COLOR.darkSteel, 'metal');
  const rod = (Math.PI / 4) * d * d * L;
  switch (type) {
    case 'socket-cap': {
      const dk = at('dk')!, k = at('k')!, depth = Math.min(at('t') ?? k / 2, k * 0.6);
      return {
        // The head keeps the envelope its standard gives it: a cylinder dk × k, with the socket let into its top.
        primitives: [cyl(dk / 2, k - depth, [0, 0, (k - depth) / 2], COLOR.black, 'metal'), tube(dk / 2, recess(at('s')!, dk / 2), depth, [0, 0, k - depth / 2], COLOR.black, 'metal'), shank(0)],
        ports: [shankPort('Under-head seat, pointing to the tip')],
        mass: grams((rod + (Math.PI / 4) * dk * dk * k) * STEEL),
      };
    }
    case 'button': {
      const dk = at('dk')!, k = at('k')!, top = Math.min(at('dl') ?? dk * 0.5, dk * 0.9);
      return {
        primitives: [cyl(dk / 2, k, [0, 0, k / 2], COLOR.black, 'metal', { radiusTop: top / 2 }), shank(0)],
        ports: [shankPort('Under-head seat, pointing to the tip')],
        mass: grams((rod + (Math.PI / 4) * dk * dk * k * 0.6) * STEEL),
      };
    }
    case 'countersunk': {
      // Measured from the top of its head, which lies flush with the surface it is sunk into.
      const dk = at('dk')!, k = Math.min(at('k')!, L);
      return {
        primitives: [cyl(d / 2, k, [0, 0, -k / 2], COLOR.black, 'metal', { radiusTop: dk / 2 }), ...(L > k ? [shank(k)] : [])],
        ports: [shankPort('Top of the head, flush with the surface; pointing to the tip')],
        mass: grams((rod + (Math.PI / 12) * k * (dk * dk + dk * d - 2 * d * d)) * STEEL),
      };
    }
    case 'hex-head': {
      const s = at('s')!, k = at('k')!;
      return {
        primitives: [extrude(hexPoints(s), k, [0, 0, k / 2], COLOR.steel, 'metal'), shank(0)],
        ports: [shankPort('Under-head seat, pointing to the tip')],
        mass: grams((rod + 0.866 * s * s * k) * STEEL),
      };
    }
    case 'set-screw': {
      const depth = Math.min(at('t') ?? d / 2, L / 2), point = z.family.point === 'cone' ? Math.min(d / 2, (L - depth) / 2) : 0;
      return {
        primitives: [
          tube(d / 2, recess(at('s')!, d / 2), depth, [0, 0, -depth / 2], COLOR.black, 'metal'),
          cyl(d / 2, L - depth - point, [0, 0, -depth - (L - depth - point) / 2], COLOR.black, 'metal'),
          // A cone point is drawn as a taper over the last half diameter: its exact angle and flat are the standard's.
          ...(point ? [cyl(d * 0.1, point, [0, 0, -L + point / 2], COLOR.black, 'metal', { radiusTop: d / 2 })] : []),
        ],
        ports: [shankPort('Socket end, pointing to the point'), { id: 'tip', kind: 'face', position: [0, 0, -L], axis: [0, 0, -1], note: 'The point, which presses on the shaft' }],
        mass: grams(rod * 0.9 * STEEL),
      };
    }
    case 'hex-nut': {
      const s = at('s')!, m = at('m')!;
      return {
        primitives: [extrude(hexPoints(s), m, [0, 0, 0], COLOR.steel, 'metal', { circles: [[0, 0, d / 2]] })],
        ports: [
          { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: m },
          { id: 'face', kind: 'face', position: [0, 0, m / 2], axis: [0, 0, 1] },
        ],
        mass: grams(0.866 * s * s * m * STEEL * 0.75),
      };
    }
    case 'lock-nut': {
      // The hexagon with its seat toward +Z, drawn as high as the thread; behind it the collar that holds the insert, toward the end of the screw.
      const s = at('s')!, h = at('h')!, hex = Math.min(at('m') ?? h * 0.7, h * 0.85), collar = h - hex, outer = (s / 2) * 0.9, mid = (outer + d / 2) / 2;
      return {
        primitives: [
          extrude(hexPoints(s), hex, [0, 0, h / 2 - hex / 2], COLOR.steel, 'metal', { circles: [[0, 0, d / 2]] }),
          tube(outer, mid, collar, [0, 0, -h / 2 + collar / 2], COLOR.steel, 'metal'),
          tube(mid, d / 2, collar, [0, 0, -h / 2 + collar / 2], COLOR.blue, 'plastic'),
        ],
        ports: [
          { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: h },
          { id: 'face', kind: 'face', position: [0, 0, h / 2], axis: [0, 0, 1], note: 'The seat: the insert is at the other end' },
        ],
        mass: grams((0.866 * s * s * hex * 0.75 + (Math.PI / 4) * (4 * outer * outer - d * d) * collar * 0.6) * STEEL),
      };
    }
    case 'washer': {
      const d1 = at('d1')!, d2 = at('d2')!, h = at('h')!;
      return {
        primitives: [tube(d2 / 2, d1 / 2, h, [0, 0, 0], COLOR.steel, 'metal')],
        ports: [{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d1, length: h }],
        mass: grams((Math.PI / 4) * (d2 * d2 - d1 * d1) * h * STEEL, 2),
      };
    }
    case 'ring-external':
    case 'ring-internal': {
      // Drawn as it sits in its groove: a closed ring as wide as its beam. Its lugs and its gap are not drawn.
      const s = at('s')!, b = at('b')!, d2 = at('d2')!, outside = type === 'ring-external';
      const inner = outside ? d2 / 2 : d2 / 2 - b, outer = outside ? d2 / 2 + b : d2 / 2;
      const faces: MechPort[] = [
        { id: 'face_a', kind: 'face', position: [0, 0, s / 2], axis: [0, 0, 1], note: 'Side face +Z' },
        { id: 'face_b', kind: 'face', position: [0, 0, -s / 2], axis: [0, 0, -1], note: 'Side face −Z' },
      ];
      return {
        primitives: [tube(outer, inner, s, [0, 0, 0], COLOR.darkSteel, 'metal')],
        ports: [outside ? { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: s, note: 'The shaft it is sprung onto' } : { id: 'outer', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: s, note: 'The bore it is sprung into' }, ...faces],
        mass: at('W') ?? grams(Math.PI * (outer * outer - inner * inner) * s * STEEL * 0.9, 2),
      };
    }
    case 'pin':
      return {
        primitives: [cyl(d / 2, L, [0, 0, 0], COLOR.chrome, 'metal')],
        ports: [
          { id: 'axis', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: L, note: 'Pin centre' },
          { id: 'end_a', kind: 'shaft', position: [0, 0, L / 2], axis: [0, 0, 1], diameter: d },
          { id: 'end_b', kind: 'shaft', position: [0, 0, -L / 2], axis: [0, 0, -1], diameter: d },
        ],
        mass: grams(rod * STEEL, 2),
      };
  }
}

/** Where a screw's origin is, in words. */
const ORIGIN: Partial<Record<FastenerType, string>> = {
  'socket-cap': 'Origin is under the head; the thread runs along −Z.',
  button: 'Origin is under the head; the thread runs along −Z.',
  'hex-head': 'Origin is under the head; the thread runs along −Z.',
  countersunk: 'Origin is on top of the head, which lies flush with the surface it is sunk into; its length is measured from there and the thread runs along −Z.',
  'set-screw': 'Origin is at its socket end; it runs along −Z to its point.',
};

function specsOf(type: FastenerType, z: Sizes, thread: ThreadFacts | undefined, name: string): Record<string, SpecValue> {
  const { d, L, at } = z;
  const specs: Record<string, SpecValue> = {};
  const put = (key: string, value: number | string | undefined) => {
    if (value !== undefined && value !== 0 && value !== '') specs[key] = value;
  };
  if (THREADED.includes(type)) {
    specs.thread = name;
    put('pitch_mm', thread?.P);
  }
  switch (type) {
    case 'socket-cap':
    case 'button':
    case 'countersunk':
    case 'hex-head':
    case 'set-screw': {
      specs.length_mm = L;
      put('head_diameter_mm', at('dk'));
      put('head_diameter_knurled_mm', at('dkk'));
      put('head_height_mm', at('k'));
      put(type === 'hex-head' ? 'across_flats_mm' : 'socket_mm', at('s'));
      // A screw longer than its thread length has a plain shank under the head.
      const b = at('b');
      if (b) put('thread_length_mm', Math.min(b, L));
      if (type !== 'set-screw') put('clearance_hole_mm', thread?.medium);
      if (thread) {
        try {
          put('tap_drill_mm', parseThread(name).tap_drill);
        } catch {
          /* a size the thread table does not hold: nothing is guessed */
        }
      }
      break;
    }
    case 'hex-nut':
      specs.across_flats_mm = at('s')!;
      specs.height_mm = at('m')!;
      break;
    case 'lock-nut':
      specs.across_flats_mm = at('s')!;
      specs.height_mm = at('h')!;
      put('thread_height_min_mm', at('m'));
      break;
    case 'washer':
      specs.inner_diameter_mm = at('d1')!;
      specs.outer_diameter_mm = at('d2')!;
      specs.thickness_mm = at('h')!;
      put('thickness_max_mm', at('hmax'));
      break;
    case 'ring-external':
    case 'ring-internal':
      specs[type === 'ring-external' ? 'shaft_diameter_mm' : 'bore_diameter_mm'] = d;
      specs.thickness_mm = at('s')!;
      specs.groove_diameter_mm = at('d2')!;
      put('groove_width_mm', at('m'));
      put('groove_depth_mm', at('t'));
      put('groove_edge_distance_mm', at('n'));
      put('free_diameter_mm', at('d3'));
      put('beam_width_mm', at('b'));
      put('lug_height_mm', at('a'));
      put('lug_hole_mm', at('d5'));
      put('fitting_space_diameter_mm', at('d4'));
      break;
    case 'pin':
      specs.diameter_mm = d;
      specs.length_mm = L;
      put('chamfer_mm', at('c'));
      break;
  }
  return { ...specs, ...z.family.specs };
}

const text = (value: number) => String(value);

function build(family: FastenerFamily, key: string, row: (number | null)[], length: number | undefined, thread: ThreadFacts | undefined, builtin: boolean): FastenerPart {
  const at = (column: FastenerColumn) => row[family.columns.indexOf(column)] ?? undefined;
  const { type } = family, d = keyDiameter(key), L = length ?? 0;
  const sizes: Sizes = { d, L, family, at };
  const size = length === undefined ? key : `${key}x${text(L)}`, shown = size.replace('x', '×');
  const ring = type === 'ring-external' || type === 'ring-internal';
  const { primitives, ports, mass } = shape(type, sizes);
  const name = ring ? `Retaining ring for a Ø${key} ${type === 'ring-external' ? 'shaft' : 'bore'} (${key}×${text(at('s')!)})` : type === 'pin' ? `Ø${shown} ${family.noun}` : `${shown} ${family.noun}`;
  const standards = [family.standard, ...(family.also ?? [])];
  const def: ModuleDef = {
    id: `fastener.${family.kind}.${family.code ? `${family.code}-` : ''}${size.toLowerCase()}`,
    name,
    domain: 'mechanical',
    category: 'fastener',
    subcategory: family.subcategory,
    standard: family.standard,
    description: [
      family.summary,
      ORIGIN[type],
      ring ? `It sits in a groove Ø${text(at('d2')!)}${at('m') ? ` × ${text(at('m')!)} wide` : ''}: cut that groove in the ${type === 'ring-external' ? 'shaft' : 'bore'} it holds on. Drawn as a closed ring in its groove, without its lugs.` : undefined,
      family.also?.length ? `Also asked for as ${family.also.join(', ')}.` : undefined,
      `Dimensions of ${family.standard}, converted from ${family.source.title}.`,
      ring && at('W') ? undefined : 'Mass estimated from its size, in steel.',
    ]
      .filter(Boolean)
      .join(' '),
    tags: [...new Set([...(family.tags ?? []), ...(THREADED.includes(type) ? [key.toLowerCase()] : []), size, ...standards, ...(family.words ?? [])])],
    specs: specsOf(type, sizes, thread, key),
    mass_g: mass,
    geometry: { primitives },
    ports,
    source: builtin ? 'builtin' : 'library',
  };
  return { def, family, type, designation: `${family.standard} ${ring ? `${key}×${text(at('s')!)}` : shown}`, size, d, ...(length !== undefined ? { length } : {}) };
}

// ───────────────────────────── every fastener of the packages in effect ─────────────────────────────

interface Built {
  revision: number;
  parts: FastenerPart[];
  families: FastenerFamily[];
  byId: Map<string, FastenerPart>;
  /** "<family id>|<size in lower case>" → the part. */
  bySize: Map<string, FastenerPart>;
  /** Families and sizes that were left out, and why: an id that was already taken. */
  skipped: string[];
}

let built: Built | null = null;

function all(): Built {
  if (built?.revision === libraryRevision()) return built;
  const parts: FastenerPart[] = [], families: FastenerFamily[] = [], byId = new Map<string, FastenerPart>(), bySize = new Map<string, FastenerPart>(), skipped: string[] = [];
  const threads = new Map<string, ThreadFacts>();
  // What a library says of a thread holds for every library after it: the app's own come first.
  for (const pkg of libraryPackages()) for (const [key, facts] of Object.entries(pkg.fasteners?.threads ?? {})) if (!threads.has(key)) threads.set(key, facts);
  const seen = new Set<string>();
  for (const pkg of libraryPackages()) {
    for (const family of pkg.fasteners?.families ?? []) {
      if (seen.has(family.id)) {
        skipped.push(`${pkg.id}: family "${family.id}" is already there`);
        continue;
      }
      seen.add(family.id);
      families.push(family);
      const lmin = family.columns.indexOf('lmin'), lmax = family.columns.indexOf('lmax');
      for (const [key, row] of Object.entries(family.rows)) {
        const lengths = HAS_LENGTH.includes(family.type) ? (family.lengths ?? []).filter((length) => length >= row[lmin]! && length <= row[lmax]!) : [undefined];
        for (const length of lengths) {
          const part = build(family, key, row, length, threads.get(key), pkg.builtin === true);
          if (byId.has(part.def.id)) {
            skipped.push(`${pkg.id}: ${part.designation} is already there`);
            continue;
          }
          parts.push(part);
          byId.set(part.def.id, part);
          bySize.set(`${family.id}|${part.size.toLowerCase()}`, part);
        }
      }
    }
  }
  built = { revision: libraryRevision(), parts, families, byId, bySize, skipped };
  return built;
}

/** Every fastener of the library, in the order of its tables. */
/**
 * The clearance holes of ISO 273 by metric thread, from the libraries' thread tables (the app's own first): what a board's
 * mounting hole for a screw is drilled to (brief 159). Medium is the usual fit; fine and coarse where the table has them.
 */
export function clearanceHoles(): { thread: string; fine?: number; medium: number; coarse?: number }[] {
  const threads = new Map<string, ThreadFacts>();
  for (const pkg of libraryPackages()) for (const [key, facts] of Object.entries(pkg.fasteners?.threads ?? {})) if (!threads.has(key)) threads.set(key, facts);
  return [...threads].filter(([, facts]) => facts.medium !== undefined).map(([thread, { fine, medium, coarse }]) => ({ thread, ...(fine ? { fine } : {}), medium: medium!, ...(coarse ? { coarse } : {}) }))
    .sort((a, b) => parseFloat(a.thread.slice(1)) - parseFloat(b.thread.slice(1)));
}

export const fastenerParts = (): FastenerPart[] => all().parts;

/** The families in effect, in the order of their files. */
export const fastenerFamilies = (): FastenerFamily[] => all().families;

/** What was left out of the packages in effect, in words. */
export const fastenersSkipped = (): string[] => all().skipped;

/** A fastener by its module id, with its family and size. */
export const fastenerPart = (id: string): FastenerPart | undefined => (id.startsWith('fastener.') ? all().byId.get(id) : undefined);

/** The module of a fastener by its id ("fastener.screw.shcs-m3x10"); the same object every time. */
export const fastenerModule = (id: string): ModuleDef | undefined => (id.startsWith('fastener.') ? all().byId.get(id)?.def : undefined);

/** The fasteners the catalogue shows before anything is searched: the popular sizes of the app's own library. */
export function popularFasteners(): ModuleDef[] {
  const { bySize } = all();
  const out: ModuleDef[] = [];
  for (const pkg of libraryPackages()) {
    if (!pkg.builtin) continue;
    for (const family of pkg.fasteners?.families ?? []) for (const size of family.popular ?? []) {
      const part = bySize.get(`${family.id}|${size.toLowerCase()}`);
      if (part && !out.includes(part.def)) out.push(part.def);
    }
  }
  return out;
}

// ───────────────────────────── finding one ─────────────────────────────

/** A standard as it is compared: "iso4762" of "ISO 4762", "iso7380" and its part "1" of "ISO 7380-1". */
function standardKey(name: string): { key: string; part?: string } | undefined {
  const m = /^\s*(iso|din|en)\s*-?\s*(\d{2,5})(?:\s*-\s*(\d))?/i.exec(name);
  return m ? { key: `${m[1].toLowerCase()}${m[2]}`, ...(m[3] ? { part: m[3] } : {}) } : undefined;
}

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The families a text names: by a standard it writes ("ISO 4762", "din912"), else by the words people use ("shcs", "nyloc", "circlip") — the longest phrase wins. */
function familiesNamed(lower: string): { families: FastenerFamily[]; rest: string; standard: boolean } {
  const { families } = all();
  const hits = new Set<FastenerFamily>();
  let rest = lower, standard = false;
  for (const m of lower.matchAll(/\b(iso|din|en)\s*-?\s*(\d{2,5})(?:\s*-\s*(\d))?(?![\d.])/g)) {
    const key = `${m[1]}${m[2]}`;
    for (const family of families) {
      if ([family.standard, ...(family.also ?? [])].some((name) => {
        const own = standardKey(name);
        return own?.key === key && (!m[3] || !own.part || own.part === m[3]);
      })) hits.add(family);
    }
    rest = rest.replace(m[0], ' ');
    standard = true;
  }
  // A standard the library does not hold names nothing: its size is not taken for another standard's.
  if (standard) return { families: [...hits], rest, standard };
  let best = 0;
  const scored: [FastenerFamily, number][] = [];
  for (const family of families) {
    let score = 0;
    for (const phrase of [family.noun.toLowerCase(), ...(family.words ?? [])]) if (phrase.length > score && new RegExp(`(^|[^a-z])${escaped(phrase)}s?($|[^a-z])`).test(lower)) score = phrase.length;
    if (score) scored.push([family, score]);
    best = Math.max(best, score);
  }
  return { families: scored.filter(([, score]) => score === best).map(([family]) => family), rest, standard };
}

/**
 * The fasteners a text names, as people and catalogues write them — "M3x10 SHCS", "ISO 4762
 * M4×16", "DIN 912 M4x16", "M5 nyloc", "DIN 471 20", "ISO 8734 6 m6 x 30" — best first. A
 * screw named without its length is every standard length of that size; a size with a length
 * and no family ("M3x10") is that screw of every kind. Nothing when the text names no fastener.
 */
export function fastenersNamed(query: string): FastenerPart[] {
  const lower = query.toLowerCase().replace(/[×*]/g, 'x').trim();
  if (!lower) return [];
  const { families: named, rest, standard } = familiesNamed(lower);
  if (standard && !named.length) return [];
  const { parts, bySize, families } = all();
  const pick = (family: FastenerFamily, size: string, length: string | undefined): FastenerPart[] => {
    if (!HAS_LENGTH.includes(family.type)) return [bySize.get(`${family.id}|${size}`)].filter((part): part is FastenerPart => !!part);
    if (length !== undefined) return [bySize.get(`${family.id}|${size}x${length}`)].filter((part): part is FastenerPart => !!part);
    return parts.filter((part) => part.family === family && part.size.toLowerCase().startsWith(`${size}x`));
  };
  const number = (value: string) => String(Number(value));
  const threaded = named.filter((family) => THREADED.includes(family.type)), plain = named.filter((family) => !THREADED.includes(family.type));
  if (threaded.length || !named.length) {
    const thread = /(?:^|[^a-z0-9])m\s?(\d{1,2}(?:\.\d)?)(?:\s*x\s*(\d{1,3}(?:\.\d)?))?(?![\d.])/.exec(rest);
    if (thread) {
      const size = `m${number(thread[1])}`, length = thread[2] === undefined ? undefined : number(thread[2]);
      // With a length it is one of the named kinds that has lengths: "M6x20 hex" is the screw, not the nut.
      const long = threaded.filter((family) => HAS_LENGTH.includes(family.type));
      if (threaded.length) return (length !== undefined && long.length ? long : threaded).flatMap((family) => pick(family, size, length));
      // A size with its length and no kind names a screw of every kind; a thread alone names too much.
      return length === undefined ? [] : families.filter((family) => THREADED.includes(family.type) && HAS_LENGTH.includes(family.type)).flatMap((family) => pick(family, size, length));
    }
  }
  // A ring or a pin is named by its family and a diameter: "DIN 471 20", "dowel pin 6x30", "ISO 8734 6 m6 x 30".
  const diameter = /(?:^|[^a-z0-9.])(?:ø|d\s?)?(\d{1,3}(?:\.\d)?)(?:\s*mm)?(?:\s*(?:m6|h8|h11))?(?:\s*x\s*(\d{1,3}(?:\.\d)?))?(?![\d.])/.exec(rest);
  if (!plain.length || !diameter) return [];
  return plain.flatMap((family) => pick(family, number(diameter[1]), diameter[2] === undefined ? undefined : number(diameter[2])));
}

/** The one fastener a designation names — the first of what it names. */
export const fastenerByDesignation = (query: string): FastenerPart | undefined => fastenersNamed(query)[0];

export interface FastenerQuery {
  /** A type of core/library/fastenerData.ts, a standard ("ISO 4762", "DIN 912"), or words ("socket head", "nyloc", "washer"). */
  kind?: string;
  /** "M3". */
  thread?: string;
  /** The shaft, bore or pin diameter of a ring or a pin. */
  diameter_mm?: number;
  length_mm?: number;
  min_length_mm?: number;
  max_length_mm?: number;
}

/** The fasteners that fit a need: by what they are, by thread or diameter, by length. Smallest first. */
export function findFasteners(query: FastenerQuery): FastenerPart[] {
  const kind = query.kind?.toLowerCase().trim();
  const named = kind ? new Set(familiesNamed(kind).families) : undefined;
  const thread = query.thread ? keyDiameter(query.thread.trim().toUpperCase()) : undefined;
  return fastenerParts()
    .filter(
      (part) =>
        (!kind || part.type === kind || part.family.kind === kind || named!.has(part.family) || (!named!.size && `${part.family.subcategory} ${part.family.noun}`.toLowerCase().includes(kind))) &&
        (thread === undefined || (THREADED.includes(part.type) && part.d === thread)) &&
        (query.diameter_mm === undefined || part.d === query.diameter_mm) &&
        (query.length_mm === undefined || part.length === query.length_mm) &&
        (query.min_length_mm === undefined || (part.length ?? 0) >= query.min_length_mm) &&
        (query.max_length_mm === undefined || (part.length !== undefined && part.length <= query.max_length_mm)),
    )
    .sort((a, b) => a.d - b.d || (a.length ?? 0) - (b.length ?? 0));
}
