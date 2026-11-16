/**
 * Fasteners as data (brief 148, roadmap item 20): a screw, a nut, a washer, a retaining ring or a
 * pin is one row of its standard's table — per thread size (or shaft, or pin diameter) the
 * dimensions the standard gives — and, for what has a length, one of the standard's nominal
 * lengths. Never a hand-written part. The files of library/mechanical/fasteners hold the
 * families; core/library/fasteners.ts makes the parts.
 */

/** What a family is drawn and measured as. A package can add families of these types; a new type needs the app. */
export const FASTENER_TYPES = ['socket-cap', 'button', 'countersunk', 'hex-head', 'set-screw', 'hex-nut', 'lock-nut', 'washer', 'ring-external', 'ring-internal', 'pin'] as const;
export type FastenerType = (typeof FASTENER_TYPES)[number];

/** The types whose rows are thread sizes ("M3"); the others are keyed by a diameter in mm ("20"). */
export const THREADED: readonly FastenerType[] = ['socket-cap', 'button', 'countersunk', 'hex-head', 'set-screw', 'hex-nut', 'lock-nut', 'washer'];
/** The types that are made in the nominal lengths of their family, between a row's lmin and lmax. */
export const HAS_LENGTH: readonly FastenerType[] = ['socket-cap', 'button', 'countersunk', 'hex-head', 'set-screw', 'pin'];

/**
 * The numbers a row may hold, by the letters the standards print — millimetres, grams. A
 * letter means what its standard means by it: `s` is the width across flats of a hexagon (a
 * head's, a nut's, a socket's) and the thickness of a retaining ring; `m` the height of a nut and
 * the width of a ring's groove.
 */
export const FASTENER_COLUMNS = {
  dk: 'Head diameter, largest (countersunk: the theoretical diameter at the surface)',
  dkk: 'Head diameter of a knurled head, largest',
  dl: 'Diameter of the flat on a button head',
  k: 'Head height, largest',
  s: 'Width across flats — of the head, the nut or the hexagon socket (nominal); of a retaining ring: its thickness',
  t: 'Depth of the hexagon socket, least; of a retaining ring: the depth of its groove',
  b: 'Thread length of a screw longer than it (reference); of a retaining ring: the width of its beam',
  lmin: 'Shortest nominal length',
  lmax: 'Longest nominal length',
  m: 'Nut height, largest; of a prevailing-torque nut: the least height of its thread; of a retaining ring: the width of its groove (H13)',
  h: 'Washer thickness, nominal; of a prevailing-torque nut: its total height, largest',
  hmax: 'Washer thickness, largest',
  d1: 'Washer hole',
  d2: 'Washer outside diameter; of a retaining ring: the diameter of its groove',
  d3: 'Retaining ring, free: inside diameter (external), outside diameter (internal)',
  d4: 'Retaining ring: the diameter of the space it needs while it is fitted',
  d5: 'Retaining ring: the holes of its lugs, least',
  a: 'Retaining ring: radial height of its lugs, largest',
  n: 'Retaining ring: the least distance of its groove from the end of the shaft or bore',
  W: 'Mass of one piece, g',
  c: 'Chamfer of a pin',
} as const;
export type FastenerColumn = keyof typeof FASTENER_COLUMNS;

/** The columns a type cannot be drawn without. */
const NEEDS: Record<FastenerType, FastenerColumn[]> = {
  'socket-cap': ['dk', 'k', 's', 'lmin', 'lmax'],
  button: ['dk', 'k', 's', 'lmin', 'lmax'],
  countersunk: ['dk', 'k', 's', 'lmin', 'lmax'],
  'hex-head': ['k', 's', 'lmin', 'lmax'],
  'set-screw': ['s', 'lmin', 'lmax'],
  'hex-nut': ['m', 's'],
  'lock-nut': ['h', 's'],
  washer: ['d1', 'd2', 'h'],
  'ring-external': ['s', 'b', 'd2'],
  'ring-internal': ['s', 'b', 'd2'],
  pin: ['lmin', 'lmax'],
};

/** What is known of a metric thread beside its diameter: its coarse pitch, and the clearance holes of ISO 273 (fine, medium, coarse). */
export interface ThreadFacts {
  P: number;
  fine?: number;
  medium?: number;
  coarse?: number;
}

export interface FastenerFamily {
  /** Unique among all families: "iso4762", "din471". */
  id: string;
  type: FastenerType;
  /** The segment of a part's id: fastener.<kind>.… — "screw", "setscrew", "nut", "washer", "ring", "pin". */
  kind: string;
  /** The word before the size in a part's id: "shcs" of fastener.screw.shcs-m3x10. Empty for the plain washer. */
  code: string;
  /** After the size in a part's name: "socket head cap screw". */
  noun: string;
  /** The catalogue's heading for it: "Socket head cap screw". */
  subcategory: string;
  /** "ISO 4762". */
  standard: string;
  /** Other standards it is asked for by: the DIN standard it replaced ("DIN 912"). */
  also?: string[];
  /** What people type for it besides its noun: "shcs", "allen", "nyloc", "circlip". */
  words?: string[];
  /** What it is and where it is used, in a sentence or two. */
  summary: string;
  tags?: string[];
  /** A set screw's point. */
  point?: 'flat' | 'cone' | 'cup';
  /** What every part of the family says of itself beside its sizes: "tolerance": "m6". */
  specs?: Record<string, string | number>;
  /** Where the rows were read. */
  source: { title: string; url?: string; license?: string; note?: string };
  /** The sizes the catalogue shows before anything is searched: "M3x10", "M3", "20", "6x30". */
  popular?: string[];
  /** The nominal lengths of the standard; a row is made in those from its lmin to its lmax. */
  lengths?: number[];
  columns: FastenerColumn[];
  /** "M3" → numbers (a thread size), or "20" → numbers (the shaft, the bore, the pin). */
  rows: Record<string, (number | null)[]>;
}

/** One file of a package: `{ "threads": { "M3": [0.5, 3.2, 3.4, 3.6] }, "families": [ … ] }`. */
export interface FastenerFile {
  threads: Record<string, ThreadFacts>;
  families: FastenerFamily[];
}

const fail = (family: string, what: string): never => {
  throw new Error(`Fastener family "${family}": ${what}`);
};

const words = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.trim().slice(0, max) : '');
const list = (raw: unknown, max: number, each: number): string[] => (Array.isArray(raw) ? raw.map((item) => words(String(item), each)).filter(Boolean).slice(0, max) : []);

/** The diameter a row's key names: 3 of "M3", 20 of "20". */
export const keyDiameter = (key: string): number => Number(key.replace(/^M/, ''));

/** One family as read from a file, checked: what it says is kept, what it may not say is refused. */
export function fastenerFamily(raw: any): FastenerFamily {
  const id = String(raw?.id ?? '');
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(id)) throw new Error(`A fastener family needs an id of lowercase letters and digits; "${id}" is not one.`);
  if (!FASTENER_TYPES.includes(raw.type)) fail(id, `type "${raw.type}" is not known. Types: ${FASTENER_TYPES.join(', ')}.`);
  const type: FastenerType = raw.type;
  const kind = String(raw.kind ?? ''), code = String(raw.code ?? '');
  if (!/^[a-z][a-z-]{1,19}$/.test(kind)) fail(id, `kind "${kind}" has to be a lowercase word, such as "screw".`);
  if (!/^([a-z0-9][a-z0-9-]{0,15})?$/.test(code)) fail(id, `code "${code}" has to be a short lowercase word, such as "shcs" — or empty.`);
  const noun = words(raw.noun, 60), subcategory = words(raw.subcategory, 60), summary = words(raw.summary, 600), standard = words(raw.standard, 40);
  if (!noun || !subcategory || !summary || !standard) fail(id, 'noun, subcategory, standard and summary are required.');

  const columns: FastenerColumn[] = Array.isArray(raw.columns) ? raw.columns : [];
  if (!columns.length || !columns.every((name) => typeof name === 'string' && name in FASTENER_COLUMNS) || new Set(columns).size !== columns.length) fail(id, `columns have to be different names out of: ${Object.keys(FASTENER_COLUMNS).join(', ')}.`);
  const missing = NEEDS[type].filter((column) => !columns.includes(column));
  if (missing.length) fail(id, `a ${type} needs the columns ${NEEDS[type].join(', ')}; ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing.`);

  const lengths: number[] = Array.isArray(raw.lengths) ? raw.lengths.map(Number) : [];
  if (HAS_LENGTH.includes(type)) {
    if (!lengths.length || lengths.length > 80 || !lengths.every((value, i) => Number.isFinite(value) && value > 0 && value <= 500 && (i === 0 || value > lengths[i - 1]))) fail(id, 'lengths lists the nominal lengths of the standard: 1 to 80 rising numbers up to 500.');
  }

  if (!raw.rows || typeof raw.rows !== 'object' || Array.isArray(raw.rows)) fail(id, 'rows are an object: size → numbers.');
  const entries = Object.entries(raw.rows as Record<string, unknown>);
  if (!entries.length || entries.length > 400) fail(id, 'a family holds 1 to 400 rows.');
  const threaded = THREADED.includes(type);
  const at = (column: FastenerColumn) => columns.indexOf(column);
  const rows: FastenerFamily['rows'] = {};
  for (const [key, cells] of entries) {
    if (!(threaded ? /^M\d{1,2}(\.\d)?$/ : /^\d{1,3}(\.\d)?$/).test(key)) fail(id, `row "${key}": ${threaded ? 'a thread size is written "M3", "M2.5"' : 'a size is its diameter in millimetres, "20"'}.`);
    if (!Array.isArray(cells) || cells.length !== columns.length) fail(id, `row ${key} needs ${columns.length} numbers (${columns.join(', ')}).`);
    const row = (cells as unknown[]).map((cell) => (cell === null || cell === undefined ? null : Number(cell)));
    if (row.some((cell) => cell !== null && !(Number.isFinite(cell) && cell >= 0 && cell < 1e5))) fail(id, `row ${key} holds something that is not a number.`);
    const value = (column: FastenerColumn) => row[at(column)] ?? 0;
    if (NEEDS[type].some((column) => !(value(column) > 0))) fail(id, `row ${key} needs ${NEEDS[type].join(', ')}.`);
    const d = keyDiameter(key);
    if (!(d > 0)) fail(id, `row "${key}" names no diameter.`);
    // What cannot be: a head no wider than its thread, a washer that does not go over its screw, a ring that is not in its groove.
    if (columns.includes('lmin') && value('lmin') > value('lmax')) fail(id, `row ${key}: its shortest length is longer than its longest.`);
    if ((type === 'socket-cap' || type === 'button' || type === 'countersunk') && !(value('dk') > d)) fail(id, `row ${key}: the head has to be wider than the thread.`);
    if ((type === 'hex-head' || type === 'hex-nut' || type === 'lock-nut') && !(value('s') > d)) fail(id, `row ${key}: the hexagon has to be wider than the thread.`);
    if ((type === 'socket-cap' || type === 'button' || type === 'countersunk' || type === 'set-screw') && !(value('s') < d)) fail(id, `row ${key}: the socket has to be narrower than the thread.`);
    if ((type === 'ring-external' || type === 'ring-internal') && !(value('s') < d && value('b') < d)) fail(id, `row ${key}: a ring is thinner and narrower than what it sits on.`);
    if (type === 'washer' && !(value('d1') >= d && value('d2') > value('d1'))) fail(id, `row ${key}: a washer's hole takes its screw, and its outside is larger than its hole.`);
    if (type === 'ring-external' && !(value('d2') < d)) fail(id, `row ${key}: the groove of a shaft is smaller than the shaft.`);
    if (type === 'ring-internal' && !(value('d2') > d)) fail(id, `row ${key}: the groove of a bore is larger than the bore.`);
    rows[key] = row;
  }

  const sourceTitle = words(raw.source?.title, 300);
  if (!sourceTitle) fail(id, 'source.title says where the rows were read; it is required.');
  const url = words(raw.source?.url, 300), license = words(raw.source?.license, 200), note = words(raw.source?.note, 900);
  const also = list(raw.also, 6, 40), typed = list(raw.words, 12, 30), tags = list(raw.tags, 12, 40);
  const specs: Record<string, string | number> = {};
  if (raw.specs && typeof raw.specs === 'object' && !Array.isArray(raw.specs)) for (const [key, value] of Object.entries(raw.specs).slice(0, 12)) if (/^[a-z][a-z0-9_]{0,39}$/.test(key) && (typeof value === 'number' || typeof value === 'string')) specs[key] = typeof value === 'string' ? value.slice(0, 120) : value;
  return {
    id,
    type,
    kind,
    code,
    noun,
    subcategory,
    standard,
    ...(also.length ? { also } : {}),
    ...(typed.length ? { words: typed.map((word) => word.toLowerCase()) } : {}),
    summary,
    ...(tags.length ? { tags } : {}),
    ...(raw.point === 'flat' || raw.point === 'cone' || raw.point === 'cup' ? { point: raw.point } : {}),
    ...(Object.keys(specs).length ? { specs } : {}),
    source: { title: sourceTitle, ...(/^https:\/\//.test(url) ? { url } : {}), ...(license ? { license } : {}), ...(note ? { note } : {}) },
    ...(Array.isArray(raw.popular) ? { popular: raw.popular.map(String).slice(0, 200) } : {}),
    ...(lengths.length ? { lengths } : {}),
    columns,
    rows,
  };
}

/** The families and the thread facts of one file of a package. */
export function fastenerFile(raw: any): FastenerFile {
  if (!Array.isArray(raw?.families) || raw.families.length > 100) throw new Error('A file of fasteners is { "families": [ … ] }, up to 100 of them — with "threads" for the pitches and clearance holes its sizes need.');
  const threads: Record<string, ThreadFacts> = {};
  if (raw.threads !== undefined) {
    if (!raw.threads || typeof raw.threads !== 'object' || Array.isArray(raw.threads) || Object.keys(raw.threads).length > 200) throw new Error('"threads" is an object: "M3" → [pitch, fine, medium, coarse clearance hole].');
    for (const [key, cells] of Object.entries(raw.threads as Record<string, unknown>)) {
      const numbers = Array.isArray(cells) ? cells.map((cell) => (cell === null ? undefined : Number(cell))) : [];
      const [P, fine, medium, coarse] = numbers;
      const d = keyDiameter(key);
      if (!/^M\d{1,2}(\.\d)?$/.test(key) || !(P! > 0 && P! < d / 2) || [fine, medium, coarse].some((hole) => hole !== undefined && !(hole > d && hole < d * 2))) throw new Error(`Thread "${key}": give its pitch and, where ISO 273 has them, its fine, medium and coarse clearance holes.`);
      threads[key] = { P: P!, ...(fine ? { fine } : {}), ...(medium ? { medium } : {}), ...(coarse ? { coarse } : {}) };
    }
  }
  return { threads, families: raw.families.map(fastenerFamily) };
}
