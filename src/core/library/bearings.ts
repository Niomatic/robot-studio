import { COLOR, cyl, extrude, rectPoints, tube } from '../catalog/helpers';
import type { MechPort, ModuleDef, Primitive, SpecValue } from '../types';
import type { BearingDesign, BearingSeries, BearingType, Closure, Column } from './bearingData';
import './builtin';
import { libraryPackages, libraryRevision } from './packages';

/**
 * Rolling bearings as parts (brief 148). Every row of every series of the library packages in
 * effect is a part for each design and closure it is made in; its id is its designation
 * ("bearing.ball.6204zz"), so a bearing is found by the code printed on it. Nothing lists them:
 * they are all made — a few thousand small objects — the first time one is asked for.
 */

export interface BearingPart {
  def: ModuleDef;
  series: BearingSeries;
  /** As it is written: "6204ZZ", "6204-2RS", "NU204", "HK0810". */
  designation: string;
  /** Without its closure: "6204". */
  basic: string;
  type: BearingType;
  closure: Closure;
  /** Bore, outside diameter and width (height, length) in mm. */
  d: number;
  D: number;
  width: number;
  /** Basic dynamic and static load ratings in N, where the catalogue the rows were read from lists them. */
  C?: number;
  C0?: number;
}

const SUFFIX: Record<Closure, string> = { open: '', Z: 'Z', ZZ: 'ZZ', RS: 'RS', '2RS': '-2RS' };
const CLOSURE_TEXT: Record<Closure, string> = {
  open: 'Open: no shields or seals, to be lubricated where it is built in.',
  Z: 'A metal shield on one side (Z).',
  ZZ: 'Metal shields on both sides (ZZ, also written 2Z); greased for life.',
  RS: 'A rubber contact seal on one side (RS).',
  '2RS': 'Rubber contact seals on both sides (2RS); greased for life, and slower than the shielded version.',
};

/** Share of the ring's envelope that is steel, by type: what a mass is estimated from where no catalogue gives it. */
const SOLIDITY: Record<BearingType, number> = {
  'deep-groove': 0.62,
  flanged: 0.66,
  'angular-contact': 0.62,
  'self-aligning': 0.6,
  cylindrical: 0.72,
  needle: 0.7,
  'drawn-cup': 0.5,
  tapered: 0.7,
  'thrust-ball': 0.6,
  'thrust-needle': 0.6,
  linear: 0.45,
  'linear-flanged': 0.45,
  'spherical-plain': 0.8,
  'rod-end': 0.8,
  'crossed-roller': 0.75,
};

const WIDTH_KEY: Partial<Record<BearingType, string>> = { 'thrust-ball': 'height_mm', 'thrust-needle': 'height_mm', linear: 'length_mm', 'linear-flanged': 'length_mm' };

const round = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Ring wall thickness used for the simplified cross-section; the thinnest miniatures leave room for what is between the rings. */
const wall = (d: number, D: number) => Math.min(Math.max(0.6, (D - d) * 0.14), (D - d) * 0.2);

/** Outer ring, inner ring and what is seen between them: a shield, a seal, a cage. */
function ring(d: number, D: number, B: number, fill: string, depth = 0.82, material: 'metal' | 'rubber' = 'metal'): Primitive[] {
  const t = wall(d, D);
  return [tube(D / 2, D / 2 - t, B, [0, 0, 0], COLOR.chrome, 'metal'), tube(d / 2 + t, d / 2, B, [0, 0, 0], COLOR.chrome, 'metal'), tube(D / 2 - t, d / 2 + t, B * depth, [0, 0, 0], fill, material)];
}

function ports(d: number, D: number, B: number): MechPort[] {
  return [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: B, note: 'Inner ring bore (shaft fit)' },
    { id: 'outer', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: D, length: B, note: 'Outer ring OD (housing fit)' },
    { id: 'face_a', kind: 'face', position: [0, 0, B / 2], axis: [0, 0, 1], note: 'Side face +Z' },
    { id: 'face_b', kind: 'face', position: [0, 0, -B / 2], axis: [0, 0, -1], note: 'Side face −Z' },
  ];
}

interface Sizes {
  d: number;
  D: number;
  B: number;
  closure: Closure;
  design?: BearingDesign;
  /** A rod end's thread. */
  thread?: 'male' | 'female';
  at(column: Column): number | undefined;
}

function shape(type: BearingType, s: Sizes): { primitives: Primitive[]; ports: MechPort[] } {
  const { d, D, B } = s;
  const base = ports(d, D, B);
  const closed = s.closure === 'RS' || s.closure === '2RS' ? ring(d, D, B, COLOR.rubber, 0.9, 'rubber') : s.closure === 'open' ? ring(d, D, B, COLOR.brass, 0.55) : ring(d, D, B, COLOR.shield);
  switch (type) {
    case 'deep-groove':
      return { primitives: closed, ports: base };
    case 'flanged': {
      const capped = s.closure !== 'open';
      const Df = (capped && s.at('Dfs')) || s.at('Df') || D + 2, Bf = (capped && s.at('Bfs')) || s.at('Bf') || Math.max(0.5, B * 0.2);
      return {
        primitives: [...closed, tube(Df / 2, D / 2 - 0.2, Bf, [0, 0, -B / 2 + Bf / 2], COLOR.chrome, 'metal')],
        ports: [...base, { id: 'flange', kind: 'face', position: [0, 0, -B / 2 + Bf], axis: [0, 0, 1], note: 'Flange face that rests on the housing' }],
      };
    }
    case 'angular-contact':
    case 'self-aligning':
      return { primitives: s.closure === 'open' ? ring(d, D, B, COLOR.brass, 0.6) : closed, ports: base };
    case 'cylindrical':
      return { primitives: ring(d, D, B, COLOR.brass), ports: base };
    case 'crossed-roller':
      return { primitives: ring(d, D, B, COLOR.darkSteel, 0.9), ports: base };
    case 'needle':
    case 'drawn-cup': {
      if (type === 'needle' && !s.design?.noInner) return { primitives: ring(d, D, B, COLOR.darkSteel), ports: base };
      // Without an inner ring it is a shell on its needles; a closed end (BK) has a cap.
      const shell = Math.max(0.5, (D - d) * 0.2);
      const closedEnd = s.design?.prefix === 'BK' ? [cyl(D / 2, 0.8, [0, 0, B / 2 - 0.4], COLOR.chrome, 'metal')] : [];
      return { primitives: [tube(D / 2, D / 2 - shell, B, [0, 0, 0], COLOR.chrome, 'metal'), tube(D / 2 - shell, d / 2, B * 0.82, [0, 0, 0], COLOR.darkSteel, 'metal'), ...closedEnd], ports: base };
    }
    case 'tapered': {
      const t = wall(d, D), cone = s.at('Bi') ?? B * 0.92, cup = s.at('Cw') ?? B * 0.78;
      return {
        // cup (outer ring) sits toward +Z, cone (inner ring) toward −Z
        primitives: [tube(D / 2, D / 2 - t, cup, [0, 0, B / 2 - cup / 2], COLOR.chrome, 'metal'), tube(d / 2 + t * 1.2, d / 2, cone, [0, 0, -B / 2 + cone / 2], COLOR.chrome, 'metal'), tube(D / 2 - t, d / 2 + t * 1.2, B * 0.7, [0, 0, 0], COLOR.darkSteel, 'metal')],
        ports: base,
      };
    }
    case 'thrust-ball':
      return { primitives: [tube(D / 2, d / 2, B * 0.3, [0, 0, B * 0.35], COLOR.chrome, 'metal'), tube(D / 2, d / 2 + 0.1, B * 0.3, [0, 0, -B * 0.35], COLOR.chrome, 'metal'), tube(D / 2 - 1, d / 2 + 1, B * 0.4, [0, 0, 0], COLOR.brass, 'metal')], ports: base };
    case 'thrust-needle':
      return { primitives: [tube(D / 2, d / 2, B, [0, 0, 0], COLOR.darkSteel, 'metal')], ports: base };
    case 'linear':
    case 'linear-flanged': {
      const body = [
        tube(D / 2, d / 2 + 0.6, B, [0, 0, 0], COLOR.chrome, 'metal'),
        tube(d / 2 + 0.6, d / 2, B - 1.2, [0, 0, 0], COLOR.black, 'plastic'),
        tube(D / 2 + 0.05, D / 2 - 0.4, 1.1, [0, 0, B * 0.3], COLOR.darkSteel, 'metal'),
        tube(D / 2 + 0.05, D / 2 - 0.4, 1.1, [0, 0, -B * 0.3], COLOR.darkSteel, 'metal'),
      ];
      if (type === 'linear') return { primitives: body, ports: base };
      const Df = s.at('Df') ?? D * 1.7, Bf = s.at('Bf') ?? 5, K = s.at('K');
      // A square flange is a square of side K with its corners cut by the circle Df.
      const corner = K ? Math.max(0, (K / Math.SQRT2 - Df / 2) / (Math.SQRT2 - 1)) : 0;
      const flange = K ? extrude(rectPoints(K, K, corner), Bf, [0, 0, -B / 2 + Bf / 2], COLOR.chrome, 'metal', { circles: [[0, 0, D / 2]] }) : tube(Df / 2, D / 2, Bf, [0, 0, -B / 2 + Bf / 2], COLOR.chrome, 'metal');
      return {
        primitives: [...body, flange],
        ports: [...base, { id: 'flange', kind: 'face', position: [0, 0, -B / 2 + Bf], axis: [0, 0, 1], note: 'Flange face that is bolted on' }],
      };
    }
    case 'spherical-plain': {
      const dk = s.at('dk') ?? (d + D) / 2, outer = s.at('Cw') ?? B * 0.7;
      return { primitives: [tube(D / 2, dk / 2 - 0.3, outer, [0, 0, 0], COLOR.darkSteel, 'metal'), tube(dk / 2, d / 2, B, [0, 0, 0], COLOR.chrome, 'metal')], ports: base };
    }
    case 'rod-end': {
      // The eye with its ball about Z; the shank runs along −Y to its end, h from the centre of the eye.
      const dk = s.at('dk') ?? (d + D) / 2, housing = s.at('Cw') ?? B * 0.75, G = s.at('G') ?? d, h = s.at('h') ?? D * 1.5;
      const male = s.thread === 'male', from = D / 2 - 1, length = Math.max(1, h - from);
      return {
        primitives: [
          tube(D / 2, dk / 2 - 0.3, housing, [0, 0, 0], COLOR.steel, 'metal'),
          tube(dk / 2, d / 2, B, [0, 0, 0], COLOR.chrome, 'metal'),
          cyl(male ? G / 2 : G * 0.75, length, [0, -(from + length / 2), 0], COLOR.steel, 'metal', { rotation: [90, 0, 0] }),
        ],
        ports: [
          ...base.filter((port) => port.id !== 'outer'),
          { id: 'thread', kind: male ? 'shaft' : 'bore', position: [0, -h, 0], axis: [0, -1, 0], diameter: G, ...(s.at('lg') ? { length: s.at('lg')! } : {}), note: male ? 'External thread: screws into the rod' : 'Internal thread: the rod screws in' },
        ],
      };
    }
  }
}

function specsOf(series: BearingSeries, designation: string, s: Sizes, speed: number | undefined): Record<string, SpecValue> {
  const type = series.type, capped = s.closure !== 'open';
  const specs: Record<string, SpecValue> = { designation, bore_mm: s.d, outer_diameter_mm: s.D, [WIDTH_KEY[type] ?? 'width_mm']: s.B };
  /** Lists a number of the row under a name, where the row has it. */
  const put = (name: string, value: number | string | undefined) => {
    if (value !== undefined && value !== 0 && value !== '') specs[name] = value;
  };
  put('chamfer_mm', s.at('r'));
  put('dynamic_load_N', s.at('C'));
  put('static_load_N', s.at('C0'));
  put('limiting_speed_rpm', speed);
  if (series.closures) specs.seal = s.closure;
  put('contact_angle_deg', series.angle);
  if (type === 'flanged' || type === 'linear-flanged') {
    put('flange_diameter_mm', (capped && s.at('Dfs')) || s.at('Df'));
    put('flange_width_mm', (capped && s.at('Bfs')) || s.at('Bf'));
    put('flange_hole_circle_mm', s.at('pcd'));
    put('flange_hole_mm', s.at('hole'));
  }
  if (type === 'tapered') {
    put('cone_width_mm', s.at('Bi'));
    put('cup_width_mm', s.at('Cw'));
    put('load_centre_mm', s.at('a'));
  }
  if (type === 'spherical-plain' || type === 'rod-end') {
    put(type === 'rod-end' ? 'housing_width_mm' : 'outer_ring_width_mm', s.at('Cw'));
    put('sphere_diameter_mm', s.at('dk'));
    put('tilt_angle_deg', s.at('alpha'));
  }
  if (type === 'rod-end') {
    put('thread', s.at('G') ? `M${s.at('G')}${s.at('P') ? `×${s.at('P')}` : ''}` : undefined);
    put('thread_kind', s.thread);
    put('thread_length_mm', s.at('lg'));
    put('centre_to_end_mm', s.at('h'));
  }
  if (type === 'cylindrical') put('under_roller_diameter_mm', s.at('Fw'));
  if (type === 'crossed-roller') put('roller_pitch_circle_mm', s.at('dp'));
  put('design', s.design?.prefix);
  if (type === 'needle' || type === 'drawn-cup') specs.axial_load = 'none';
  // A cylindrical roller bearing holds the shaft axially by its ribs, lightly: NJ one way, NUP both, NU and N not at all.
  if (type === 'cylindrical') specs.axial_load = s.design?.prefix === 'NJ' ? 'one direction, light' : s.design?.prefix === 'NUP' ? 'both directions, light' : 'none (floating)';
  if (type === 'thrust-ball' || type === 'thrust-needle') specs.radial_load = 'none';
  put('dimension_series', series.plan);
  return specs;
}

function build(series: BearingSeries, key: string, row: (number | null)[], design: BearingDesign | undefined, closure: Closure, builtin: boolean): BearingPart {
  const index = (column: Column) => series.columns.indexOf(column);
  const at = (column: Column) => row[index(column)] ?? undefined;
  const capped = closure !== 'open';
  const d = (design?.noInner && at('Fw')) || at('d')!;
  const D = at('D')!;
  const B = (capped && at('Bs')) || at('B') || at('T') || at('L')!;
  const sizes: Sizes = { d, D, B, closure, design, at, ...(series.thread ? { thread: series.thread } : {}) };
  const basic = `${design?.prefix ?? ''}${key}`, designation = `${basic}${SUFFIX[closure]}`;
  const { primitives, ports: mates } = shape(series.type, sizes);
  const listed = (capped && at('ms')) || at('m');
  const mass = listed ?? round((Math.PI / 4) * (D * D - d * d) * B * 7.85e-3 * SOLIDITY[series.type]);
  // A catalogue's limiting speed is for the open and shielded versions: a contact seal runs slower, by a figure that is the maker's.
  const speed = closure === 'RS' || closure === '2RS' ? at('ns') : at('n');
  const alias = series.alias && basic.startsWith(series.alias.from) ? `${series.alias.to}${basic.slice(series.alias.from.length)}` : undefined;
  const rated = at('C') !== undefined;
  const def: ModuleDef = {
    id: `bearing.${series.kind}.${designation.toLowerCase().replace(/\//g, '-')}`,
    name: `${designation} ${series.noun} ${d}×${D}×${B}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: series.subcategory,
    ...(series.standard ? { standard: series.standard } : {}),
    description: [
      series.summary,
      design?.note,
      series.closures ? CLOSURE_TEXT[closure] : undefined,
      alias ? `Also written ${alias}${SUFFIX[closure] ? ` with its closure (${alias}-2Z, ${alias}-2RS1 …)` : ''}.` : undefined,
      rated ? `Load ratings${speed ? ' and limiting speed' : ''} as listed in ${series.source.title}: another maker's bearing of this designation has the same boundary dimensions and may be rated differently.` : `Boundary dimensions from ${series.source.title}; its load ratings depend on the maker.`,
      listed === undefined ? 'Mass estimated from its size.' : undefined,
    ]
      .filter(Boolean)
      .join(' '),
    tags: [...new Set([...(series.tags ?? []), designation, basic, ...(alias ? [alias] : []), ...(capped ? [closure] : []), `${d}x${D}x${B}`])],
    specs: specsOf(series, designation, sizes, speed),
    mass_g: mass,
    geometry: { primitives },
    ports: mates,
    source: builtin ? 'builtin' : 'library',
  };
  return { def, series, designation, basic, type: series.type, closure, d, D, width: B, ...(at('C') ? { C: at('C')! } : {}), ...(at('C0') ? { C0: at('C0')! } : {}) };
}

// ───────────────────────────── every bearing of the packages in effect ─────────────────────────────

/**
 * Whether a row is made with a closure. A table says it by what it lists: the width of the
 * shielded version (miniatures), the limiting speed of the sealed one — a row without them is
 * not made that way. A series that has neither column is made in every closure it names.
 */
function made(series: BearingSeries, row: (number | null)[], closure: Closure): boolean {
  const at = (column: Column) => series.columns.indexOf(column);
  const has = (column: Column) => at(column) >= 0, value = (column: Column) => row[at(column)] ?? null;
  if (closure === 'open') return value('B') !== null || value('T') !== null || value('L') !== null;
  const sealed = closure === 'RS' || closure === '2RS';
  if (has('Bs') && value('Bs') === null) return false;
  if (has('ns') && (sealed || !has('Bs')) && value('ns') === null) return false;
  return true;
}

/** A designation as it is compared: capitals, no spaces or dashes, the makers' own names for shields and seals brought to ZZ and 2RS. */
export function designationKey(text: string): string {
  return text
    .toUpperCase()
    .replace(/[\s._-]+/g, '')
    .replace(/(2RS1|2RSH|2RSR|2RSL|DDU|LLU)$/, '2RS')
    .replace(/(2ZR|2Z)$/, 'ZZ')
    .replace(/(RS1|RSH|RSR)$/, 'RS');
}

interface Built {
  revision: number;
  parts: BearingPart[];
  byId: Map<string, BearingPart>;
  byKey: Map<string, BearingPart>;
  /** Series and rows that were left out, and why: an id that was already taken. */
  skipped: string[];
}

let built: Built | null = null;

function all(): Built {
  if (built?.revision === libraryRevision()) return built;
  const parts: BearingPart[] = [], byId = new Map<string, BearingPart>(), byKey = new Map<string, BearingPart>(), skipped: string[] = [];
  const seenSeries = new Set<string>();
  for (const pkg of libraryPackages()) {
    for (const series of pkg.bearings ?? []) {
      if (seenSeries.has(series.id)) {
        skipped.push(`${pkg.id}: series "${series.id}" is already there`);
        continue;
      }
      seenSeries.add(series.id);
      const has = (column: Column) => series.columns.indexOf(column);
      for (const design of series.designs ?? [undefined]) {
        // A column is:<PREFIX> says which rows are made in a design; without one, all are.
        const flag = design ? has(`is:${design.prefix}`) : -1;
        for (const [key, row] of Object.entries(series.rows)) {
          if (flag >= 0 && row[flag] !== 1) continue;
          for (const closure of series.closures ?? (['open'] as Closure[])) {
            if (!made(series, row, closure)) continue;
            const part = build(series, key, row, design, closure, pkg.builtin === true);
            if (byId.has(part.def.id)) {
              skipped.push(`${pkg.id}: ${part.designation} is already there`);
              continue;
            }
            parts.push(part);
            byId.set(part.def.id, part);
            const alias = series.alias && part.basic.startsWith(series.alias.from) ? `${series.alias.to}${part.basic.slice(series.alias.from.length)}${SUFFIX[closure]}` : null;
            for (const name of [part.designation, ...(alias ? [alias] : [])]) if (!byKey.has(designationKey(name))) byKey.set(designationKey(name), part);
          }
        }
      }
    }
  }
  built = { revision: libraryRevision(), parts, byId, byKey, skipped };
  return built;
}

/** Every bearing of the library, in the order of its tables. */
export const bearingParts = (): BearingPart[] => all().parts;

/** What was left out of the packages in effect, in words. */
export const bearingsSkipped = (): string[] => all().skipped;

/** A bearing by its module id, with what its row says of it. */
export const bearingPart = (id: string): BearingPart | undefined => (id.startsWith('bearing.') ? all().byId.get(id) : undefined);

/** The module of a bearing by its id ("bearing.ball.6204zz"); the same object every time. */
export const bearingModule = (id: string): ModuleDef | undefined => (id.startsWith('bearing.') ? all().byId.get(id)?.def : undefined);

/**
 * The bearing a designation names, as people and catalogues write it: "6204 ZZ", "6204-2Z",
 * "61804-2RS1", "NU 204 ECP". What a maker adds after the designation — cage, clearance, grease
 * ("C3", "ECP", "J2/Q") — does not change the size: the longest designation the text starts with.
 */
export function bearingByDesignation(text: string): BearingPart | undefined {
  return bearingNamed(text)?.part;
}

/** The same, with what of the text was not the designation: the maker's own suffix ("C3"), in capitals. */
export function bearingNamed(text: string): { part: BearingPart; rest: string } | undefined {
  const { byKey } = all();
  const key = designationKey(text);
  const exact = byKey.get(key);
  if (exact) return { part: exact, rest: '' };
  for (let length = key.length - 1; length >= 3; length--) {
    // The rest has to start with a letter: 62045 is not the bearing 6204.
    if (!/[A-Z/]/.test(key[length])) continue;
    const hit = byKey.get(designationKey(key.slice(0, length)));
    // And it follows a number or a closure: after 7204A, the C of 7204AC is another contact angle, not a maker's note.
    if (hit && (hit.closure !== 'open' || /\d$/.test(hit.designation))) return { part: hit, rest: key.slice(length).replace(/^\//, '') };
  }
  return undefined;
}

/** The bearings whose designation starts with what was typed ("620" → 6200 … 6209), shortest first. */
export function bearingsStarting(text: string): BearingPart[] {
  const key = designationKey(text);
  if (key.length < 2) return [];
  const hits = new Set<BearingPart>();
  for (const [name, part] of all().byKey) if (name.startsWith(key)) hits.add(part);
  return [...hits].sort((a, b) => a.designation.length - b.designation.length);
}

/** The bearings the catalogue shows before anything is searched: the popular sizes of the app's own library. */
export function popularBearings(): ModuleDef[] {
  const { byKey } = all();
  const out: ModuleDef[] = [];
  for (const pkg of libraryPackages()) {
    if (!pkg.builtin) continue;
    for (const series of pkg.bearings ?? []) for (const name of series.popular ?? []) {
      const part = byKey.get(designationKey(name));
      if (part && !out.includes(part.def)) out.push(part.def);
    }
  }
  return out;
}

export interface BearingQuery {
  /** A type of core/library/bearingData.ts, or a word of the series' heading ("needle", "thrust"). */
  type?: string;
  bore_mm?: number;
  outer_mm?: number;
  /** The largest outside diameter and width that fit. */
  max_outer_mm?: number;
  max_width_mm?: number;
  min_dynamic_load_N?: number;
  closure?: string;
}

/** The bearings that fit a place: by bore, by the room there is, by the load. Smallest outside diameter first. */
export function findBearings(query: BearingQuery): BearingPart[] {
  const type = query.type?.toLowerCase(), closure = query.closure ? designationKey(query.closure) : undefined;
  return bearingParts()
    .filter(
      (part) =>
        (!type || part.type === type || `${part.series.subcategory} ${part.series.noun} ${part.series.kind}`.toLowerCase().includes(type)) &&
        (query.bore_mm === undefined || part.d === query.bore_mm) &&
        (query.outer_mm === undefined || part.D === query.outer_mm) &&
        (query.max_outer_mm === undefined || part.D <= query.max_outer_mm) &&
        (query.max_width_mm === undefined || part.width <= query.max_width_mm) &&
        (query.min_dynamic_load_N === undefined || (part.C ?? 0) >= query.min_dynamic_load_N) &&
        (!closure || designationKey(part.closure) === closure),
    )
    .sort((a, b) => a.D - b.D || a.width - b.width);
}
