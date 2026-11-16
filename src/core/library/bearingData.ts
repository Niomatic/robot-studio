/**
 * Rolling bearings as data (brief 148): a bearing is one row of a series' table — its
 * designation, its boundary dimensions as its standard gives them, and what a maker's catalogue
 * lists for it — never a hand-written part. The files of library/mechanical/bearings hold the
 * series; core/library/bearings.ts makes the parts.
 */

/** What a series is drawn and measured as. A package can add series of these types; a new type needs the app. */
export const BEARING_TYPES = [
  'deep-groove',
  'flanged',
  'angular-contact',
  'self-aligning',
  'cylindrical',
  'needle',
  'drawn-cup',
  'tapered',
  'thrust-ball',
  'thrust-needle',
  'linear',
  'linear-flanged',
  'spherical-plain',
  'rod-end',
  'crossed-roller',
] as const;
export type BearingType = (typeof BEARING_TYPES)[number];

/** How a deep-groove bearing is closed: open, a metal shield on one or both sides, a rubber seal on one or both. */
export const CLOSURES = ['open', 'Z', 'ZZ', 'RS', '2RS'] as const;
export type Closure = (typeof CLOSURES)[number];

/**
 * The numbers a row may hold, by the letters catalogues print. Millimetres, newtons, rpm, grams.
 * d, D and one of B / T / L are required.
 */
export const COLUMNS = {
  d: 'Bore; for a bearing without inner ring, the shaft under the rollers (Fw)',
  D: 'Outside diameter',
  B: 'Width',
  T: 'Total width (tapered) or height (thrust)',
  L: 'Length (linear)',
  Bs: 'Width of the shielded or sealed version (miniatures): a row without it is made open only',
  r: 'Smallest chamfer',
  C: 'Basic dynamic load rating, N',
  C0: 'Basic static load rating, N',
  n: 'Limiting speed with grease, rpm',
  ns: 'Limiting speed of the version with contact seals, rpm: a row without it is not made with seals',
  m: 'Mass, g',
  ms: 'Mass of the shielded or sealed version, g',
  Df: 'Flange outside diameter (a square flange: its side)',
  Bf: 'Flange width',
  Bfs: 'Flange width of the shielded or sealed version',
  Dfs: 'Flange outside diameter of the shielded or sealed version',
  Fw: 'Diameter under the rollers, with the inner ring taken out',
  Bi: 'Inner ring (cone) width',
  Cw: 'Outer ring (cup) width',
  a: 'Distance of the load centre from the back face',
  dk: 'Sphere diameter',
  alpha: 'Tilt angle, degrees',
  dp: 'Pitch circle of the rollers',
  pcd: 'Pitch circle of the flange holes',
  hole: 'Flange hole diameter',
  K: 'Side of a square flange (Df is then the circle its corners are cut by)',
  G: 'Thread diameter of a rod end',
  P: 'Thread pitch, where it is a fine one',
  h: 'Centre of the eye to the end of the shank (rod end)',
  lg: 'Thread length (rod end)',
} as const;
/** A number of a row by its letter — or `is:<PREFIX>`, 1 where the row is made in the design of that prefix (`is:NJ`, `is:BK`). */
export type Column = keyof typeof COLUMNS | `is:${string}`;

const isColumn = (name: unknown): name is Column => typeof name === 'string' && (name in COLUMNS || /^is:[A-Z]{1,6}$/.test(name));

export interface BearingDesign {
  /** Written before the row's key: "NU", "NJ", "HK", "BK", "RNA". */
  prefix: string;
  /** What this design is, in a sentence. */
  note: string;
  /** Without an inner ring: the bore is the shaft under the rollers (Fw). */
  noInner?: boolean;
}

export interface BearingSeries {
  /** Unique among all series: "62", "618", "mr", "nu2", "hk". */
  id: string;
  type: BearingType;
  /** The segment of a part's id: bearing.<kind>.<designation> — "ball", "needle", "cylindrical", "tapered", "thrust", "linear", "plain", "crossed". */
  kind: string;
  /** After the designation in a part's name: "ball bearing", "needle roller bearing". */
  noun: string;
  /** The catalogue's heading for it: "Deep-groove ball". */
  subcategory: string;
  /** "ISO 15 · DIN 625-1". */
  standard?: string;
  /** What it carries and how it is used, in a sentence or two. */
  summary: string;
  tags?: string[];
  /** The ISO 15 dimension series its sizes follow ("02"): series that share one agree on D and B for a bore — the tests hold them to it. */
  plan?: string;
  /** Contact angle in degrees (angular contact). */
  angle?: number;
  /** A rod end's shank: an external (male) or an internal (female) thread. */
  thread?: 'male' | 'female';
  /** A designation is also written with `to` in place of `from` at its start: 6804 = 61804. */
  alias?: { from: string; to: string };
  /** Designs that share the rows; a row's key then is the number after the prefix ("204" of NU204). */
  designs?: BearingDesign[];
  /** The closures the series is made with; "open" alone when absent. */
  closures?: Closure[];
  /** Where the rows were read. */
  source: { title: string; url?: string; note?: string };
  /** The designations the catalogue shows before anything is searched. */
  popular?: string[];
  columns: Column[];
  rows: Record<string, (number | null)[]>;
}

const fail = (series: string, what: string): never => {
  throw new Error(`Bearing series "${series}": ${what}`);
};

const words = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.trim().slice(0, max) : '');

/** One series as read from a file, checked: what it says is kept, what it may not say is refused. */
export function bearingSeries(raw: any): BearingSeries {
  const id = String(raw?.id ?? '');
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(id)) throw new Error(`A bearing series needs an id of lowercase letters and digits; "${id}" is not one.`);
  if (!BEARING_TYPES.includes(raw.type)) fail(id, `type "${raw.type}" is not known. Types: ${BEARING_TYPES.join(', ')}.`);
  const kind = String(raw.kind ?? '');
  if (!/^[a-z][a-z-]{1,19}$/.test(kind)) fail(id, `kind "${kind}" has to be a lowercase word, such as "ball".`);
  const noun = words(raw.noun, 60), subcategory = words(raw.subcategory, 60), summary = words(raw.summary, 600);
  if (!noun || !subcategory || !summary) fail(id, 'noun, subcategory and summary are required.');
  const columns: Column[] = Array.isArray(raw.columns) ? raw.columns : [];
  if (!columns.length || !columns.every(isColumn) || new Set(columns).size !== columns.length) fail(id, `columns have to be different names out of: ${Object.keys(COLUMNS).join(', ')} — or is:<PREFIX> for a design.`);
  const widths = (['B', 'T', 'L'] as Column[]).filter((column) => columns.includes(column));
  if (!columns.includes('d') || !columns.includes('D') || widths.length !== 1) fail(id, 'columns need d, D and exactly one of B, T, L.');
  const need = ['d', 'D'].map((column) => columns.indexOf(column as Column));
  // A width, or — a bearing that is only made shielded — the width of that version.
  const width = [widths[0], 'Bs' as Column].map((column) => columns.indexOf(column)).filter((at) => at >= 0);
  if (!raw.rows || typeof raw.rows !== 'object' || Array.isArray(raw.rows)) fail(id, 'rows are an object: designation → numbers.');
  const rows: BearingSeries['rows'] = {};
  const entries = Object.entries(raw.rows as Record<string, unknown>);
  if (!entries.length || entries.length > 2000) fail(id, 'a series holds 1 to 2000 rows.');
  for (const [key, cells] of entries) {
    if (!/^[A-Z0-9][A-Z0-9/.-]{0,23}$/.test(key)) fail(id, `row "${key}": a designation is capital letters, digits, "/", "." and "-".`);
    if (!Array.isArray(cells) || cells.length !== columns.length) fail(id, `row ${key} needs ${columns.length} numbers (${columns.join(', ')}).`);
    const row = (cells as unknown[]).map((cell) => (cell === null || cell === undefined ? null : Number(cell)));
    if (row.some((cell) => cell !== null && !(Number.isFinite(cell) && cell >= 0 && cell < 1e7))) fail(id, `row ${key} holds something that is not a number.`);
    if (need.some((at) => !(row[at]! > 0)) || !width.some((at) => row[at]! > 0)) fail(id, `row ${key} needs its bore, outside diameter and width.`);
    if (!(row[need[1]]! > row[need[0]]!)) fail(id, `row ${key}: the outside diameter has to be larger than the bore.`);
    rows[key] = row;
  }
  const designs: BearingDesign[] | undefined = Array.isArray(raw.designs)
    ? raw.designs.map((design: any) => {
        const prefix = String(design?.prefix ?? '');
        if (!/^[A-Z]{1,6}$/.test(prefix)) fail(id, `a design's prefix is 1–6 capital letters; "${prefix}" is not.`);
        return { prefix, note: words(design.note, 300), ...(design.noInner === true ? { noInner: true } : {}) };
      })
    : undefined;
  const closures: Closure[] | undefined = Array.isArray(raw.closures) ? raw.closures.filter((closure: Closure) => CLOSURES.includes(closure)) : undefined;
  const alias = raw.alias && /^[A-Z0-9]{1,6}$/.test(String(raw.alias.from)) && /^[A-Z0-9/]{1,8}$/.test(String(raw.alias.to)) ? { from: String(raw.alias.from), to: String(raw.alias.to) } : undefined;
  const sourceTitle = words(raw.source?.title, 200);
  if (!sourceTitle) fail(id, 'source.title says where the rows were read; it is required.');
  const url = words(raw.source?.url, 300), note = words(raw.source?.note, 600), standard = words(raw.standard, 80), plan = words(raw.plan, 4);
  return {
    id,
    type: raw.type,
    kind,
    noun,
    subcategory,
    ...(standard ? { standard } : {}),
    summary,
    ...(Array.isArray(raw.tags) ? { tags: raw.tags.map((tag: unknown) => words(tag, 40)).filter(Boolean).slice(0, 12) } : {}),
    ...(plan ? { plan } : {}),
    ...(Number.isFinite(raw.angle) ? { angle: Number(raw.angle) } : {}),
    ...(raw.thread === 'male' || raw.thread === 'female' ? { thread: raw.thread } : {}),
    ...(alias ? { alias } : {}),
    ...(designs?.length ? { designs } : {}),
    ...(closures?.length ? { closures } : {}),
    source: { title: sourceTitle, ...(/^https:\/\//.test(url) ? { url } : {}), ...(note ? { note } : {}) },
    ...(Array.isArray(raw.popular) ? { popular: raw.popular.map(String).slice(0, 200) } : {}),
    columns,
    rows,
  };
}

/** The series of one file of a package: `{ "series": [...] }`. */
export function bearingFile(raw: any): BearingSeries[] {
  if (!Array.isArray(raw?.series)) throw new Error('A file of bearings is { "series": [ … ] }.');
  return raw.series.map(bearingSeries);
}
