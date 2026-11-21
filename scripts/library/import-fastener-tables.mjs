// Converts published tables of fastener dimensions into library/mechanical/fasteners/*.json.
//
// Two open transcriptions of the standards are read, and every cell both hold is compared:
//   bd_warehouse               (Apache-2.0)  src/bd_warehouse/data/*.csv   https://github.com/gumyr/bd_warehouse
//   FreeCAD Fasteners Workbench (LGPL-2.1)   FsData/*.csv                  https://github.com/shaise/FreeCAD_FastenersWB
// A third reading decides between them: scripts/library/fastener-standards.json, the tables of the
// standards themselves (and, for retaining rings, of two makers' catalogues). A cell it gives is the
// library's; where a transcription lacks that cell or differs, the standard's is taken and the
// difference is reported. What a family takes from which transcription is said in FAMILIES below and
// written into each family's "source"; everything else is in library/mechanical/fasteners/CROSSCHECK.md.
// No dimension is typed here.
//
// Run: node scripts/library/import-fastener-tables.mjs <bd_warehouse data folder> <FsData folder>
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const bdDir = resolve(process.argv[2] ?? process.env.ROBOT_STUDIO_BD_WAREHOUSE ?? join(root, '.tools/bd_warehouse/src/bd_warehouse/data'));
const fsDir = resolve(process.argv[3] ?? process.env.ROBOT_STUDIO_FASTENERS_WB ?? join(root, '.tools/FreeCAD_FastenersWB/FsData'));
const out = join(root, 'library/mechanical/fasteners');

const BD = 'bd_warehouse', FS = 'FreeCAD Fasteners Workbench';
const used = new Map(); // file → sha256

function read(dir, name) {
  const bytes = readFileSync(join(dir, name));
  used.set(`${dir === bdDir ? BD : dir === fsDir ? FS : 'scripts/library'}: ${name}`, createHash('sha256').update(bytes).digest('hex'));
  const text = bytes.toString('utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** One line of CSV as cells; quotes may hold commas. */
function cells(line) {
  const row = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { row.push(cell); cell = ''; } else cell += c;
  }
  row.push(cell);
  return row.map((text) => text.trim());
}

const number = (text) => (text === undefined || text === '' ? undefined : Number.isFinite(Number(text)) ? Number(text) : undefined);

/** "M3-0.5" → M3, "(M14)" → M14, "3 mm" → 3. */
const sizeKey = (text) => text.replace(/[()]/g, '').replace(/\s*mm$/, '').replace(/^(M[\d.]+)-.*$/, '$1').trim();

/** A table of bd_warehouse: size → { column → text }. Its header names a standard before each letter: "iso4762:dk". */
function bdTable(name) {
  const [header, ...lines] = read(bdDir, `${name}.csv`).split(/\r?\n/).filter((line) => line.trim());
  const columns = cells(header);
  const rows = new Map(), pitch = new Map();
  for (const line of lines) {
    const row = cells(line);
    const key = sizeKey(row[0]);
    const p = /^M[\d.]+-([\d.]+)$/.exec(row[0]);
    // A size is listed once for each pitch, and only its coarse one carries the dimensions: the fullest row is the size's.
    const filled = row.filter((cell) => cell !== '').length;
    if (rows.has(key) && filled <= rows.get(key).filled) continue;
    if (p) pitch.set(key, Number(p[1]));
    rows.set(key, { ...Object.fromEntries(columns.map((column, i) => [column, row[i]])), filled });
  }
  return { rows, pitch, get: (key, column) => number(rows.get(key)?.[column]) };
}

/** The tables of one FsData file by their titles: a title line (or several that share a table), a header, rows up to a blank line. */
function fsTables(name) {
  const tables = new Map();
  let titles = [], header = null, rows = null;
  const close = () => {
    const table = rows;
    if (header && table) for (const title of titles) tables.set(title, { rows: table, get: (key, column) => number(table.get(key)?.[column]) });
    titles = []; header = null; rows = null;
  };
  for (const line of read(fsDir, `${name}.csv`).split(/\r?\n/)) {
    if (!line.trim()) { close(); continue; }
    const row = cells(line);
    if (row.length === 1 && !header) { titles.push(row[0]); continue; }
    if (!header) { header = row; rows = new Map(); continue; }
    rows.set(sizeKey(row[0]), Object.fromEntries(header.map((column, i) => [column, row[i]])));
  }
  close();
  return tables;
}

// ───────────────────────────── the sources ─────────────────────────────

const bd = Object.fromEntries(['socket_head_cap_parameters', 'button_head_parameters', 'countersunk_head_parameters', 'hex_head_parameters', 'setscrew_parameters', 'hex_nut_parameters', 'plain_washer_parameters', 'clearance_hole_sizes'].map((name) => [name, bdTable(name)]));
const bdRings = { din471: bdTable('din471'), din472: bdTable('din472') };
const bdLengths = Object.fromEntries(read(bdDir, 'nominal_screw_lengths.csv').split(/\r?\n/).slice(1).filter(Boolean).map((line) => { const [type, , list] = cells(line); return [type, list.split(',').map(Number)]; }));
const fs = {};
for (const name of ['iso4762def', 'iso7380def', 'iso10642def', 'iso4017head', 'iso4026def', 'iso4032def', 'iso4035def', 'iso7040def', 'iso10511def', 'iso7089def', 'iso7092def', 'iso7093def', 'din471def', 'din472def', 'iso2338def', 'iso8734def']) for (const [title, table] of fsTables(name)) fs[title] = table;

/** The first and second choice threads of ISO 261 from M1.6 to M24. */
const THREADS = ['M1.6', 'M2', 'M2.5', 'M3', 'M3.5', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M18', 'M20', 'M22', 'M24'];

/** The hexagon keys there are, read from the socket sizes the tables list as nominal. */
const KEYS = [...new Set([...THREADS.map((key) => bd.socket_head_cap_parameters.get(key, 'iso4762:s')), ...THREADS.map((key) => bd.setscrew_parameters.get(key, 'iso4026:s'))].filter(Boolean))].sort((a, b) => a - b);
/** A socket listed by its largest width is named by the key that goes into it. */
const keyFor = (max) => (max === undefined ? undefined : KEYS.filter((key) => key <= max + 1e-9).pop());

// A column says where its numbers come from: `take` gives the value, `check` another reading of the same quantity.
const fromBd = (table, column, map = (v) => v) => ({ source: BD, value: (key) => map((table.rows ? table : bd[table]).get(key, column)) });
const fromFs = (title, column, map = (v) => v) => ({ source: FS, value: (key) => map(fs[title].get(key, column)) });
const col = (take, check) => ({ take, check });

const BD_URL = 'https://github.com/gumyr/bd_warehouse', FS_URL = 'https://github.com/shaise/FreeCAD_FastenersWB';
const both = (bdFiles, fsFiles, note) => ({ title: `${BD} and the ${FS}`, url: BD_URL, license: 'Apache-2.0 (bd_warehouse) and LGPL-2.1 (FreeCAD Fasteners Workbench)', note: `bd_warehouse: ${bdFiles}. FreeCAD Fasteners Workbench: ${fsFiles}. ${note}` });
const onlyFs = (files, note) => ({ title: `the ${FS}`, url: FS_URL, license: 'LGPL-2.1', note: `${files}. ${note}` });
const onlyBd = (files, note) => ({ title: BD, url: BD_URL, license: 'Apache-2.0', note: `${files}. ${note}` });

const SCREW_TAGS = ['screw', 'bolt', 'پیچ'];

const FAMILIES = [
  {
    file: 'screws', id: 'iso4762', type: 'socket-cap', kind: 'screw', code: 'shcs', noun: 'socket head cap screw', subcategory: 'Socket head cap screw', standard: 'ISO 4762', also: ['DIN 912'],
    words: ['shcs', 'cap screw', 'socket head', 'socket cap', 'allen screw', 'allen bolt'],
    summary: 'Hexagon socket head cap screw: a cylindrical head with a hex socket, the screw of machine building — it sits in a counterbore or on a washer and is tightened with a hex key.',
    tags: [...SCREW_TAGS, 'allen', 'آلن'],
    popular: ['M2x6', 'M2x8', 'M2x10', 'M2.5x6', 'M2.5x10', 'M3x6', 'M3x8', 'M3x10', 'M3x12', 'M3x16', 'M3x20', 'M3x30', 'M4x10', 'M4x16', 'M4x20', 'M4x30', 'M5x12', 'M5x20', 'M5x30', 'M6x16', 'M6x30', 'M8x20', 'M8x40'],
    sizes: THREADS, lengths: 'iso4762', fsLengths: 'ISO4762length',
    columns: {
      dk: col(fromFs('ISO4762def', 'dk_max')),
      dkk: col(fromBd('socket_head_cap_parameters', 'iso4762:dk')),
      k: col(fromBd('socket_head_cap_parameters', 'iso4762:k'), fromFs('ISO4762def', 'k')),
      s: col(fromBd('socket_head_cap_parameters', 'iso4762:s')),
      t: col(fromBd('socket_head_cap_parameters', 'iso4762:t'), fromFs('ISO4762def', 't')),
      b: col(fromFs('ISO4762def', 'b')),
      lmin: col(fromBd('socket_head_cap_parameters', 'iso4762:short'), fromFs('ISO4762range', 'Min_L')),
      lmax: col(fromBd('socket_head_cap_parameters', 'iso4762:long'), fromFs('ISO4762range', 'Max_L')),
    },
    source: both('socket_head_cap_parameters.csv, nominal_screw_lengths.csv', 'iso4762def.csv', 'k, s, t, the length range and the nominal lengths are bd_warehouse\'s, whose head diameter is that of a knurled head (dkk); the plain head diameter dk — which the part is drawn with — and the thread length b are the workbench\'s.'),
  },
  {
    file: 'screws', id: 'iso7380-1', type: 'button', kind: 'screw', code: 'bhcs', noun: 'button head screw', subcategory: 'Button head screw', standard: 'ISO 7380-1',
    words: ['bhcs', 'button head', 'button screw', 'dome head'],
    summary: 'Hexagon socket button head screw: a low rounded head that needs no counterbore — for covers and panels, not for high preload (its socket is small).',
    tags: [...SCREW_TAGS, 'button', 'allen'],
    popular: ['M3x6', 'M3x8', 'M3x10', 'M4x8', 'M4x12', 'M5x10', 'M5x16'],
    sizes: THREADS, lengths: 'iso7380_1', fsLengths: 'ISO7380-1length',
    columns: {
      dk: col(fromBd('button_head_parameters', 'iso7380_1:dk'), fromFs('ISO7380-1def', 'dk')),
      dl: col(fromBd('button_head_parameters', 'iso7380_1:dl')),
      k: col(fromBd('button_head_parameters', 'iso7380_1:k'), fromFs('ISO7380-1def', 'k')),
      s: col(fromBd('button_head_parameters', 'iso7380_1:s', keyFor)),
      t: col(fromBd('button_head_parameters', 'iso7380_1:t'), fromFs('ISO7380-1def', 't_min')),
      b: col(fromFs('ISO7380-1def', 'b')),
      lmin: col(fromBd('button_head_parameters', 'iso7380_1:short'), fromFs('ISO7380-1range', 'Min_L')),
      lmax: col(fromBd('button_head_parameters', 'iso7380_1:long'), fromFs('ISO7380-1range', 'Max_L')),
    },
    source: both('button_head_parameters.csv, nominal_screw_lengths.csv', 'iso7380def.csv', 'All but the thread length b is bd_warehouse\'s. It lists the socket by its largest width; s here is the key that goes into it.'),
  },
  {
    file: 'screws', id: 'iso10642', type: 'countersunk', kind: 'screw', code: 'fhcs', noun: 'countersunk socket screw', subcategory: 'Countersunk screw', standard: 'ISO 10642', also: ['DIN 7991'],
    words: ['fhcs', 'countersunk', 'csk', 'flat head', 'countersunk screw'],
    summary: 'Hexagon socket countersunk head screw: a 90° head that lies flush in a countersink. It centres itself in its hole, so two of them cannot share a part with a third fit; its socket is small.',
    tags: [...SCREW_TAGS, 'countersunk', 'flat head', 'allen', 'خزینه'],
    popular: ['M3x8', 'M3x10', 'M3x12', 'M4x10', 'M4x16', 'M5x12', 'M5x20'],
    sizes: THREADS, lengths: 'iso10642', fsLengths: 'ISO10642length',
    columns: {
      dk: col(fromFs('ISO10642def', 'dk_theo')),
      k: col(fromFs('ISO10642def', 'csh_height')),
      s: col(fromBd('countersunk_head_parameters', 'iso10642:s', keyFor)),
      t: col(fromFs('ISO10642def', 't'), fromBd('countersunk_head_parameters', 'iso10642:t')),
      b: col(fromFs('ISO10642def', 'b')),
      lmin: col(fromBd('countersunk_head_parameters', 'iso10642:short'), fromFs('ISO10642range', 'Min_L')),
      lmax: col(fromBd('countersunk_head_parameters', 'iso10642:long'), fromFs('ISO10642range', 'Max_L')),
    },
    source: both('countersunk_head_parameters.csv, nominal_screw_lengths.csv', 'iso10642def.csv', 'The head — its theoretical diameter dk at the surface, its height k, the socket depth t — and the thread length b are the workbench\'s: they describe the 90° head of ISO 10642. bd_warehouse lists under this standard a smaller head (dk 6, k 1.7 for M3); its socket and its lengths are taken.'),
  },
  {
    file: 'screws', id: 'iso4017', type: 'hex-head', kind: 'screw', code: 'hex', noun: 'hex head screw', subcategory: 'Hex head screw', standard: 'ISO 4017', also: ['DIN 933'],
    words: ['hex head', 'hex bolt', 'hexagon head', 'hex screw', 'hex cap screw'],
    summary: 'Hexagon head screw, threaded to the head: tightened from outside with a spanner or a socket, where there is room around the head.',
    tags: [...SCREW_TAGS, 'hex', 'hexagon', 'شش‌گوش'],
    popular: ['M4x12', 'M5x16', 'M6x20', 'M8x25', 'M10x30'],
    sizes: THREADS, lengths: 'iso4017', fsLengths: 'ISO4017length',
    columns: {
      k: col(fromFs('ISO4017def', 'k'), fromBd('hex_head_parameters', 'iso4014:k')),
      s: col(fromBd('hex_head_parameters', 'iso4017:s'), fromFs('ISO4017def', 's')),
      lmin: col(fromBd('hex_head_parameters', 'iso4017:short'), fromFs('ISO4017range', 'Min_L')),
      lmax: col(fromBd('hex_head_parameters', 'iso4017:long'), fromFs('ISO4017range', 'Max_L')),
    },
    source: both('hex_head_parameters.csv, nominal_screw_lengths.csv', 'iso4017head.csv', 'The head height k is the nominal one, the workbench\'s (it agrees with bd_warehouse\'s for ISO 4014, the same head; under ISO 4017 bd_warehouse lists the largest height of product grade B). Width across flats, length range and nominal lengths are bd_warehouse\'s.'),
  },
  ...[
    ['iso4026', 'flat', 'ISO 4026', 'DIN 913', 'flat point', 'A flat point presses on a flat or a hardened shaft without marking it much; the usual set screw.'],
    ['iso4027', 'cone', 'ISO 4027', 'DIN 914', 'cone point', 'A cone point digs into a drilled spot or the shaft itself and locates as well as it holds.'],
    ['iso4029', 'cup', 'ISO 4029', 'DIN 916', 'cup point', 'A cup point bites a ring into the shaft: the firmest hold, and it marks the shaft.'],
  ].map(([id, point, standard, din, pointName, about]) => ({
    file: 'setscrews', id, type: 'set-screw', kind: 'setscrew', code: point, noun: `set screw, ${pointName}`, subcategory: 'Set screw', standard, also: [din], point,
    words: [`${pointName} set screw`, `${point} set screw`, `${point} grub screw`, ...(point === 'flat' ? ['set screw', 'grub screw', 'setscrew'] : [])],
    summary: `Hexagon socket set screw (grub screw) with a ${pointName}: headless, it disappears into its thread and holds a hub, a pulley or a collar on a shaft. ${about}`,
    tags: ['set screw', 'grub screw', 'screw', point, 'allen', 'پیچ مغزی'],
    popular: point === 'cup' ? ['M3x3', 'M3x4', 'M4x4', 'M4x6', 'M5x5', 'M5x8'] : point === 'flat' ? ['M3x4', 'M4x6'] : [],
    sizes: THREADS, lengths: 'iso4026', fsLengths: `${standard.replace(' ', '')}length`,
    columns: {
      s: col(fromBd('setscrew_parameters', 'iso4026:s'), fromFs(`${standard.replace(' ', '')}def`, 's')),
      t: col(fromBd('setscrew_parameters', 'iso4026:t')),
      lmin: col(fromBd('setscrew_parameters', 'iso4026:short'), fromFs(`${standard.replace(' ', '')}range`, 'Min_L')),
      lmax: col(fromBd('setscrew_parameters', 'iso4026:long'), fromFs(`${standard.replace(' ', '')}range`, 'Max_L')),
    },
    source: both('setscrew_parameters.csv, nominal_screw_lengths.csv (its table of ISO 4026)', 'iso4026def.csv', `Socket, socket depth of the longer screws, length range and nominal lengths are bd_warehouse's for ISO 4026${point === 'flat' ? '' : `; the workbench gives ${standard} the same table, which is what this family rests on — the dimensions of the point itself are not held`}.`),
  })),
  {
    file: 'nuts', id: 'iso4032', type: 'hex-nut', kind: 'nut', code: 'hex', noun: 'hex nut', subcategory: 'Hex nut', standard: 'ISO 4032', also: ['DIN 934'],
    words: ['nut', 'hex nut', 'hexagon nut', 'full nut'],
    summary: 'Hexagon nut, style 1: the ordinary nut.',
    tags: ['nut', 'مهره'],
    popular: ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10'],
    sizes: THREADS,
    columns: {
      m: col(fromBd('hex_nut_parameters', 'iso4032:m'), fromFs('ISO4032def', 'm')),
      s: col(fromBd('hex_nut_parameters', 'iso4032:s'), fromFs('ISO4032def', 's_nom')),
    },
    source: onlyBd('hex_nut_parameters.csv', 'Compared cell by cell with the FreeCAD Fasteners Workbench (iso4032def.csv).'),
  },
  {
    file: 'nuts', id: 'iso4035', type: 'hex-nut', kind: 'nut', code: 'thin', noun: 'thin hex nut', subcategory: 'Thin nut', standard: 'ISO 4035', also: ['DIN 439'],
    words: ['thin nut', 'jam nut', 'low nut', 'lock nut thin', 'half nut'],
    summary: 'Thin hexagon nut (chamfered): about half the height of a full nut — a jam nut against another nut, or a nut where there is no room. It does not carry the full load of its screw.',
    tags: ['nut', 'thin', 'jam nut', 'مهره'],
    popular: ['M3', 'M4', 'M5', 'M6'],
    sizes: THREADS,
    columns: {
      m: col(fromBd('hex_nut_parameters', 'iso4035:m'), fromFs('ISO4035def', 'm')),
      s: col(fromBd('hex_nut_parameters', 'iso4035:s'), fromFs('ISO4035def', 's_nom')),
    },
    source: onlyBd('hex_nut_parameters.csv', 'Compared cell by cell with the FreeCAD Fasteners Workbench (iso4035def.csv).'),
  },
  {
    file: 'locknuts', id: 'iso7040', type: 'lock-nut', kind: 'nut', code: 'lock', noun: 'lock nut, nylon insert', subcategory: 'Lock nut', standard: 'ISO 7040', also: ['DIN 982'],
    words: ['lock nut', 'locknut', 'nyloc', 'nylock', 'nylon nut', 'self-locking nut', 'prevailing torque nut'],
    summary: 'Prevailing-torque hexagon nut with a non-metallic insert, style 1 (the high form): the nylon ring grips the thread, so it does not shake loose and holds at any position — also without being tightened against anything. Not for hot places.',
    tags: ['nut', 'lock nut', 'nyloc', 'self-locking', 'مهره قفلی'],
    popular: ['M3', 'M4', 'M5', 'M6', 'M8'],
    sizes: THREADS,
    columns: { h: col(fromFs('ISO7040def', 'h_max')), s: col(fromFs('ISO7040def', 's_max')), m: col(fromFs('ISO7040def', 'm_min')) },
    source: onlyFs('iso7040def.csv', 'h is the largest total height, s the width across flats, m the least height of the thread.'),
  },
  {
    file: 'locknuts', id: 'iso10511', type: 'lock-nut', kind: 'nut', code: 'lock-thin', noun: 'thin lock nut, nylon insert', subcategory: 'Lock nut', standard: 'ISO 10511', also: ['DIN 985'],
    words: ['thin lock nut', 'thin nyloc', 'low lock nut', 'thin locknut'],
    summary: 'Prevailing-torque hexagon thin nut with a non-metallic insert: the low nylon-insert nut that is in most hardware assortments. It holds against shaking loose; it does not carry the full load of its screw.',
    tags: ['nut', 'lock nut', 'nyloc', 'self-locking', 'thin', 'مهره قفلی'],
    popular: ['M3', 'M4', 'M5'],
    sizes: THREADS,
    columns: { h: col(fromFs('ISO10511def', 'h_max')), s: col(fromFs('ISO10511def', 's_max')), m: col(fromFs('ISO10511def', 'm_min')) },
    source: onlyFs('iso10511def.csv', 'h is the largest total height, s the width across flats, m the least height of the thread.'),
  },
  {
    file: 'washers', id: 'iso7089', type: 'washer', kind: 'washer', code: '', noun: 'flat washer', subcategory: 'Washer', standard: 'ISO 7089', also: ['DIN 125'],
    words: ['washer', 'flat washer', 'plain washer'],
    summary: 'Plain washer, normal series: spreads the load of a screw head or a nut and protects the surface under it.',
    tags: ['washer', 'واشر'],
    popular: ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8'],
    sizes: THREADS,
    columns: {
      d1: col(fromBd('plain_washer_parameters', 'iso7089:d1'), fromFs('ISO7089def', 'd1_min')),
      d2: col(fromBd('plain_washer_parameters', 'iso7089:d2'), fromFs('ISO7089def', 'd2_max')),
      h: col(fromFs('ISO7089def', 'h')),
      hmax: col(fromBd('plain_washer_parameters', 'iso7089:h'), fromFs('ISO7089def', 'h_max')),
    },
    source: both('plain_washer_parameters.csv', 'iso7089def.csv', 'Hole and outside diameter are bd_warehouse\'s, which lists the largest thickness (hmax); the nominal thickness h, which the part is drawn with, is the workbench\'s.'),
  },
  {
    file: 'washers-small', id: 'iso7092', type: 'washer', kind: 'washer', code: 'small', noun: 'flat washer, small', subcategory: 'Washer', standard: 'ISO 7092', also: ['DIN 433'],
    words: ['small washer', 'narrow washer'],
    summary: 'Plain washer, small series: no wider than the head of a socket head cap screw, for a washer inside a counterbore or beside a wall.',
    tags: ['washer', 'small', 'واشر'],
    popular: ['M3', 'M4', 'M5'],
    sizes: THREADS,
    columns: { d1: col(fromFs('ISO7092def', 'd1_min')), d2: col(fromFs('ISO7092def', 'd2_max')), h: col(fromFs('ISO7092def', 'h')), hmax: col(fromFs('ISO7092def', 'h_max')) },
    source: onlyFs('iso7092def.csv', 'd1 is the least hole, d2 the largest outside diameter, h the nominal thickness.'),
  },
  {
    file: 'washers', id: 'iso7093-1', type: 'washer', kind: 'washer', code: 'large', noun: 'flat washer, large', subcategory: 'Washer', standard: 'ISO 7093-1', also: ['DIN 9021'],
    words: ['large washer', 'wide washer', 'fender washer', 'penny washer'],
    summary: 'Plain washer, large series: about three times the thread in diameter — for plastic, printed parts, wood and slots, where a normal washer would sink in.',
    tags: ['washer', 'large', 'fender', 'واشر'],
    popular: ['M3', 'M4', 'M5', 'M6'],
    sizes: THREADS,
    columns: {
      d1: col(fromBd('plain_washer_parameters', 'iso7093:d1'), fromFs('ISO7093-1def', 'd1_min')),
      d2: col(fromBd('plain_washer_parameters', 'iso7093:d2'), fromFs('ISO7093-1def', 'd2_max')),
      h: col(fromFs('ISO7093-1def', 'h')),
      hmax: col(fromBd('plain_washer_parameters', 'iso7093:h'), fromFs('ISO7093-1def', 'h_max')),
    },
    source: both('plain_washer_parameters.csv', 'iso7093def.csv', 'Hole and outside diameter are bd_warehouse\'s, which lists the largest thickness (hmax); the nominal thickness h, which the part is drawn with, is the workbench\'s.'),
  },
  ...[
    ['din471', 'ring-external', 'ext', 'DIN 471', 'DIN471def', 'retaining ring for shafts', 'shaft', ['circlip', 'retaining ring', 'external circlip', 'external retaining ring', 'shaft circlip', 'snap ring', 'seeger ring'], ['8', '10', '12', '15', '17', '20', '25', '30']],
    ['din472', 'ring-internal', 'int', 'DIN 472', 'DIN472def', 'retaining ring for bores', 'bore', ['internal circlip', 'internal retaining ring', 'bore circlip', 'internal snap ring'], ['16', '19', '22', '26', '28', '32', '35', '47']],
  ].map(([id, type, code, standard, title, noun, seat, typed, popular]) => {
    const table = bdRings[id];
    const column = (name, checked) => col(fromBd(table, name), checked ? fromFs(title, checked) : undefined);
    return {
      file: 'rings', id, type, kind: 'ring', code, noun, subcategory: 'Retaining ring', standard,
      words: typed,
      summary: type === 'ring-external'
        ? 'Retaining ring (circlip) for a shaft: sprung into a groove, it makes a shoulder that holds a bearing, a gear or a wheel in place along the shaft. Fitted with circlip pliers; it takes axial load in proportion to its groove.'
        : 'Retaining ring (circlip) for a bore: sprung into a groove inside a housing, it makes a shoulder that holds a bearing in its seat. Fitted with internal circlip pliers.',
      tags: ['circlip', 'retaining ring', 'snap ring', seat, 'خار'],
      popular,
      sizes: [...table.rows.keys()].filter((key) => Number(key) <= 300),
      columns: { s: column('s', 'S'), d3: column('d3', 'd_3'), a: column('a', 'a_Max'), b: column('b', 'b'), d5: column('d5', 'd5_Min'), d2: column('d2', 'groove_dia'), m: column('m'), t: column('t'), n: column('n'), d4: column('d4'), W: column('W') },
      source: onlyBd(`${id}.csv`, 'Compared, where it lists them, with the FreeCAD Fasteners Workbench. W is the mass of one ring in grams (the table gives kg per 1000).'),
    };
  }),
  ...[
    ['iso8734', 'dowel', 'ISO 8734', 'DIN 6325', 'ISO8734', 'dowel pin, hardened', 'Dowel pin', ['dowel pin', 'dowel', 'hardened pin', 'locating pin'], { tolerance: 'm6', hardened: 'yes' }, ['2x8', '2x10', '3x8', '3x10', '3x12', '3x16', '4x12', '4x16', '5x16', '5x20', '6x20', '6x30', '8x30'],
      'Parallel pin of hardened steel, ground to m6: the dowel pin. Pressed into a reamed H7 hole it locates two parts on each other exactly and takes shear; two of them fix a position that screws only clamp.'],
    ['iso2338', 'parallel', 'ISO 2338', 'DIN 7', 'ISO2338', 'parallel pin', 'Parallel pin', ['parallel pin', 'cylindrical pin', 'unhardened pin'], { tolerance: 'm6 or h8 — say which when ordering', hardened: 'no' }, ['3x10', '4x16', '5x20', '6x24'],
      'Parallel pin of unhardened steel or stainless steel: a plain pin as an axle, a hinge or a locator under light load. Made to m6 (a press fit in H7) or h8 (a sliding fit).'],
  ].map(([id, code, standard, din, title, noun, subcategory, typed, specs, popular, summary]) => ({
    file: 'pins', id, type: 'pin', kind: 'pin', code, noun, subcategory, standard, also: [din],
    words: typed, summary, tags: ['pin', 'dowel', 'پین'], specs, popular,
    sizes: [...fs[`${title}def`].rows.keys()].filter((key) => Number(key) >= 1 && Number(key) <= 20),
    lengths: null, fsLengths: `${title}length`,
    columns: { c: col(fromFs(`${title}def`, 'c')), lmin: col(fromFs(`${title}range`, id === 'iso2338' ? 'min_L' : 'Min_L')), lmax: col(fromFs(`${title}range`, id === 'iso2338' ? 'max_L' : 'Max_L')) },
    source: onlyFs(`${id}def.csv`, 'c is the chamfer; diameters from 1 to 20 mm are taken.'),
  })),
];

// What the standards themselves say: the third reading (see the head of this file).
const standards = JSON.parse(read(import.meta.dirname, 'fastener-standards.json')).families;

/** The columns a type cannot be drawn without (core/library/fastenerData.ts holds the same). */
const NEEDED = { 'socket-cap': ['dk', 'k', 's', 'lmin', 'lmax'], button: ['dk', 'k', 's', 'lmin', 'lmax'], countersunk: ['dk', 'k', 's', 'lmin', 'lmax'], 'hex-head': ['k', 's', 'lmin', 'lmax'], 'set-screw': ['s', 'lmin', 'lmax'], 'hex-nut': ['m', 's'], 'lock-nut': ['h', 's'], washer: ['d1', 'd2', 'h'], 'ring-external': ['s', 'b', 'd2'], 'ring-internal': ['s', 'b', 'd2'], pin: ['lmin', 'lmax'] };

// ───────────────────────────── conversion ─────────────────────────────

const disagreements = [], dropped = [], settled = [], corrected = [], filledIn = [], lengthNotes = [], coverage = [];
const files = new Map();
const same = (a, b) => Math.abs(a - b) < 1e-9;

for (const family of FAMILIES) {
  const names = Object.keys(family.columns);
  const third = standards[family.id];
  const says = (key, name) => third?.rows[key]?.[third.columns.indexOf(name)] ?? undefined;
  const rows = {};
  let cells = 0, confirmed = 0;
  for (const key of family.sizes) {
    const row = names.map((name) => family.columns[name].take.value(key));
    const notes = [];
    names.forEach((name, i) => {
      const column = family.columns[name], other = column.check?.value(key), standard = says(key, name);
      if (other !== undefined && row[i] !== undefined && !same(other, row[i])) disagreements.push({ family: family.standard, key, name, taken: row[i], from: column.take.source, other, otherFrom: column.check.source, standard });
      if (standard === undefined) return;
      // The standard's own table decides: taken where a transcription lacks the cell, or differs.
      const was = row[i];
      if (was === undefined) notes.push(() => filledIn.push({ family: family.standard, key, name, value: standard }));
      else if (!same(was, standard)) notes.push(() => corrected.push({ family: family.standard, key, name, was, from: column.take.source, other: other !== undefined && !same(other, standard) ? other : undefined, value: standard }));
      row[i] = standard;
    });
    // A size the family's table does not hold in full is not made.
    const lacking = NEEDED[family.type].filter((name) => row[names.indexOf(name)] === undefined);
    if (lacking.length) {
      if (lacking.length < NEEDED[family.type].length) dropped.push(`${family.standard} ${key}: ${lacking.join(', ')} not listed`);
      continue;
    }
    for (const note of notes) note();
    // Where no third reading settles it, a reading that contradicts its own row is not taken: a ring is thinner than its groove is wide.
    if (names.includes('m') && family.columns.s.check && says(key, 's') === undefined) {
      const at = names.indexOf('s'), m = row[names.indexOf('m')], other = family.columns.s.check.value(key);
      if (m !== undefined && row[at] >= m && other !== undefined && other < m) {
        settled.push(`${family.standard} ${key}: s ${row[at]} (${family.columns.s.take.source}) is not thinner than its own groove, m ${m}; ${other} (${family.columns.s.check.source}) is, and was taken`);
        row[at] = other;
      }
    }
    cells += row.filter((cell) => cell !== undefined).length;
    confirmed += names.filter((name) => says(key, name) !== undefined).length;
    rows[key] = row.map((cell) => cell ?? null);
  }
  // A column nobody fills is not written.
  const filled = names.filter((_, i) => Object.values(rows).some((row) => row[i] !== null));
  // The nominal lengths: the standard's own list where it was read, else a transcription's.
  const transcribed = family.lengths === undefined ? undefined : family.lengths === null ? [...fs[family.fsLengths].rows.keys()].map(Number) : bdLengths[family.lengths];
  const lengths = transcribed && (third?.lengths ?? transcribed);
  if (transcribed) {
    const lmax = Math.max(...Object.values(rows).map((row) => row[names.indexOf('lmax')])), lmin = Math.min(...Object.values(rows).map((row) => row[names.indexOf('lmin')]));
    const within = (list) => list.filter((length) => length >= lmin && length <= lmax);
    const lists = [[family.lengths === null ? FS : BD, within(transcribed)], ...(family.lengths !== null && fs[family.fsLengths] ? [[FS, within([...fs[family.fsLengths].rows.keys()].map(Number))]] : [])];
    const differ = lists.map(([source, list]) => {
      const extra = list.filter((length) => !lengths.includes(length)), missing = within(lengths).filter((length) => !list.includes(length));
      return extra.length || missing.length ? `${source} ${[extra.length ? `adds ${extra.join(', ')}` : '', missing.length ? `lacks ${missing.join(', ')}` : ''].filter(Boolean).join(' and ')}` : '';
    }).filter(Boolean);
    lengthNotes.push(`| ${family.standard} | ${third?.lengths ? `the standard (${third.read.split(';')[0]})` : lists[0][0]} | ${within(lengths).join(', ')} | ${differ.length ? differ.join('; ') : third?.lengths ? (lists.length > 1 ? 'both transcriptions agree with it' : `the ${lists[0][0]} agrees with it`) : lists.length > 1 ? 'the two transcriptions agree; no third reading' : 'no second reading'} |`);
  }
  const made = lengths ? lengths.filter((length) => Object.values(rows).some((row) => length >= row[names.indexOf('lmin')] && length <= row[names.indexOf('lmax')])) : undefined;
  coverage.push(`| ${family.standard} | ${Object.keys(rows).length} | ${cells} | ${confirmed} | ${third ? `${third.source} — ${third.read}` : '—'} |`);
  const { file, sizes: _sizes, columns: _columns, fsLengths: _fsLengths, lengths: _lengths, ...meta } = family;
  if (third) meta.source = { ...meta.source, note: `${meta.source.note} Held against ${third.source} (${third.read}): a cell that reading gives is the one the library has.` };
  const list = files.get(file) ?? [];
  list.push({ ...meta, ...(made ? { lengths: made } : {}), columns: filled, rows: Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, row.filter((_, i) => filled.includes(names[i]))])) });
  files.set(file, list);
}

// Threads: the coarse pitch, and the clearance holes of ISO 273.
const threads = {};
// ISO 273:1979, section 2. The upstream CSV rounds these medium and coarse series up.
const iso273Corrections = { M12: [13, 13.5, 14.5], M14: [15, 15.5, 16.5], M16: [17, 17.5, 18.5] };
for (const key of THREADS) {
  const P = bd.hex_nut_parameters.pitch.get(key), other = fs.ISO4032def.get(key, 'P');
  if (other !== undefined && other !== P) disagreements.push({ family: 'thread', key, name: 'P', taken: P, from: BD, other, otherFrom: FS });
  const clearance = iso273Corrections[key] ?? ['Close', 'Normal', 'Loose'].map(series => bd.clearance_hole_sizes.get(key, series) ?? null);
  threads[key] = [P, ...clearance];
}

// ───────────────────────────── writing ─────────────────────────────

const line = (list) => `[${list.map((item) => JSON.stringify(item)).join(', ')}]`;
const NL = String.fromCharCode(10);
function familyText(family) {
  const { columns, rows, ...meta } = family;
  // Lists on one line, the source as a small block: a family reads as a card above its table.
  const value = (item) => (Array.isArray(item) ? line(item) : typeof item === 'object' ? JSON.stringify(item, null, 2).split(NL).join(`${NL}      `) : JSON.stringify(item));
  const head = Object.entries(meta).map(([key, item]) => `      ${JSON.stringify(key)}: ${value(item)}`).join(`,${NL}`);
  const body = Object.entries(rows).map(([key, row]) => `        ${JSON.stringify(key)}: ${line(row)}`).join(`,${NL}`);
  return [`    {`, `${head},`, `      "columns": ${line(columns)},`, `      "rows": {`, body, `      }`, `    }`].join(NL);
}
function write(name, text) {
  const path = join(out, name), temporary = `${path}.tmp`;
  writeFileSync(temporary, text);
  renameSync(temporary, path);
}

let parts = 0;
for (const [file, list] of files) {
  const threadsText = file === 'screws' ? `  "threads": {\n${Object.entries(threads).map(([key, row]) => `    ${JSON.stringify(key)}: ${line(row)}`).join(',\n')}\n  },\n` : '';
  write(`${file}.json`, `{\n${threadsText}  "families": [\n${list.map(familyText).join(',\n')}\n  ]\n}\n`);
  for (const family of list) {
    const lmin = family.columns.indexOf('lmin'), lmax = family.columns.indexOf('lmax');
    for (const row of Object.values(family.rows)) parts += family.lengths ? family.lengths.filter((length) => length >= row[lmin] && length <= row[lmax]).length : 1;
  }
}

const shown = (value) => (value === undefined ? '—' : String(value));
const report = [
  '# Fastener tables: what was read, and where the readings differ',
  '',
  'Written by `scripts/library/import-fastener-tables.mjs`; do not edit. The library is converted from two open',
  'transcriptions of the standards — bd_warehouse and the FreeCAD Fasteners Workbench — and every cell both hold is',
  'compared. A third reading decides: the tables of the standards themselves (`scripts/library/fastener-standards.json`),',
  'read from the text layer of their PDFs by script, or from the page images of their scans by eye. A cell the third',
  'reading gives is the one the library has.',
  '',
  '## How much the third reading covers',
  '',
  '| Standard | Sizes | Cells | Of them given by the third reading | The third reading |',
  '| --- | --- | --- | --- | --- |',
  ...coverage,
  '',
  'A cell the third reading does not give is a transcription\'s alone (compared with the other transcription where both hold it).',
  '',
  `## Corrected: the transcription that was taken differs from the standard (${corrected.length})`,
  '',
  '| Standard | Size | Column | The standard: taken | The transcription | From | The other transcription, where it is wrong too |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...corrected.map((item) => `| ${item.family} | ${item.key} | ${item.name} | ${item.value} | ${item.was} | ${item.from} | ${shown(item.other)} |`),
  '',
  `## Filled in: no transcription that is taken holds the cell (${filledIn.length})`,
  '',
  '| Standard | Size | Column | The standard: taken |',
  '| --- | --- | --- | --- |',
  ...filledIn.map((item) => `| ${item.family} | ${item.key} | ${item.name} | ${item.value} |`),
  '',
  `## Where the two transcriptions differ (${disagreements.length})`,
  '',
  '| Standard | Size | Column | First | From | Second | From | The standard |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...disagreements.map((item) => `| ${item.family} | ${item.key} | ${item.name} | ${item.taken} | ${item.from} | ${item.other} | ${item.otherFrom} | ${item.standard === undefined ? 'not read: the first is taken' : item.standard} |`),
  '',
  `## Settled by the row itself, where no third reading gives the cell (${settled.length})`,
  '',
  ...(settled.length ? settled.map((text) => `- ${text}`) : ['None.']),
  '',
  '## Nominal lengths',
  '',
  '| Standard | Taken from | The lengths, within the family\'s sizes | The other readings |',
  '| --- | --- | --- | --- |',
  ...lengthNotes,
  '',
  `## Sizes a table holds only in part, and that are not made (${dropped.length})`,
  '',
  ...(dropped.length ? dropped.map((text) => `- ${text}`) : ['None.']),
  '',
  '## Files read',
  '',
  '| File | SHA-256 |',
  '| --- | --- |',
  ...[...used].sort().map(([name, hash]) => `| ${name} | \`${hash}\` |`),
  '',
].join('\n');
write('CROSSCHECK.md', report);

console.log(`${[...files.values()].flat().length} families, ${parts} parts in ${files.size} files → ${out}`);
console.log(`${corrected.length} cells corrected and ${filledIn.length} filled in from the standards; the two transcriptions differ in ${disagreements.length} cells; ${dropped.length} sizes are held in part. See CROSSCHECK.md.`);
