// Converts the KiCad footprints the standard library names into library/electrical/footprints/*.json.
// The families (library/electrical/families/*.json) say which footprints are needed; nothing else is taken.
// Run: node scripts/library/import-kicad-footprints.mjs [path to KiCad's share/kicad/footprints]
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const source = resolve(process.argv[2] ?? process.env.ROBOT_STUDIO_KICAD_FOOTPRINTS ?? join(root, '.tools/kicad/share/kicad/footprints'));
const library = join(root, 'library/electrical');

/** A KiCad s-expression as nested arrays; atoms are strings. */
function parse(text) {
  let i = 0;
  const list = () => {
    const out = [];
    for (;;) {
      while (/\s/.test(text[i])) i++;
      const c = text[i];
      if (c === undefined) throw new Error('Unbalanced s-expression.');
      if (c === ')') { i++; return out; }
      if (c === '(') { i++; out.push(list()); continue; }
      if (c === '"') {
        let s = '';
        for (i++; text[i] !== '"'; i++) s += text[i] === '\\' ? text[++i] : text[i];
        i++; out.push(s); continue;
      }
      const start = i;
      while (!/[\s()]/.test(text[i])) i++;
      out.push(text.slice(start, i));
    }
  };
  while (text[i] !== '(') i++;
  i++;
  return list();
}

const r4 = (n) => Math.round(n * 10000) / 10000;
const child = (node, key) => node.find((item) => Array.isArray(item) && item[0] === key);
const children = (node, key) => node.filter((item) => Array.isArray(item) && item[0] === key);
const numbers = (node, key) => child(node, key)?.slice(1).map(Number);
const layerOf = (node) => child(node, 'layer')?.[1];

/** Points along an arc given KiCad's start, mid and end. */
function arcPoints([sx, sy], [mx, my], [ex, ey]) {
  const d = 2 * (sx * (my - ey) + mx * (ey - sy) + ex * (sy - my));
  if (Math.abs(d) < 1e-9) return [[sx, sy], [ex, ey]];
  const s2 = sx * sx + sy * sy, m2 = mx * mx + my * my, e2 = ex * ex + ey * ey;
  const cx = (s2 * (my - ey) + m2 * (ey - sy) + e2 * (sy - my)) / d, cy = (s2 * (ex - mx) + m2 * (sx - ex) + e2 * (mx - sx)) / d;
  const radius = Math.hypot(sx - cx, sy - cy), a0 = Math.atan2(sy - cy, sx - cx), am = Math.atan2(my - cy, mx - cx);
  let a1 = Math.atan2(ey - cy, ex - cx);
  const turn = (from, to) => ((to - from) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = turn(a0, am) < turn(a0, a1), sweep = ccw ? turn(a0, a1) : -turn(a1, a0);
  const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 16)));
  return Array.from({ length: steps + 1 }, (_, k) => [cx + radius * Math.cos(a0 + sweep * k / steps), cy + radius * Math.sin(a0 + sweep * k / steps)]);
}

/** Every drawing of one layer as polylines, in KiCad's frame. */
function polylines(fp, layer) {
  const out = [];
  for (const node of fp) {
    if (!Array.isArray(node) || layerOf(node) !== layer) continue;
    const start = numbers(node, 'start'), end = numbers(node, 'end');
    if (node[0] === 'fp_line') out.push([start, end]);
    else if (node[0] === 'fp_rect') out.push([start, [end[0], start[1]], end, [start[0], end[1]], start]);
    else if (node[0] === 'fp_circle') {
      const centre = numbers(node, 'center'), radius = Math.hypot(end[0] - centre[0], end[1] - centre[1]);
      out.push(Array.from({ length: 49 }, (_, k) => [centre[0] + radius * Math.cos(k * Math.PI / 24), centre[1] + radius * Math.sin(k * Math.PI / 24)]));
    } else if (node[0] === 'fp_arc') out.push(arcPoints(start, numbers(node, 'mid'), end));
    else if (node[0] === 'fp_poly') { const pts = children(child(node, 'pts'), 'xy').map((xy) => xy.slice(1).map(Number)); out.push([...pts, pts[0]]); }
  }
  return out;
}

/** Joins polylines that share an end into longer ones, so a courtyard drawn line by line is one outline. */
function chain(lines) {
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4;
  const rest = lines.map((line) => [...line]), out = [];
  while (rest.length) {
    let line = rest.shift();
    for (let grown = true; grown;) {
      grown = false;
      for (let k = 0; k < rest.length; k++) {
        const other = rest[k];
        const joined = same(line.at(-1), other[0]) ? [...line, ...other.slice(1)] : same(line.at(-1), other.at(-1)) ? [...line, ...other.reverse().slice(1)]
          : same(line[0], other.at(-1)) ? [...other, ...line.slice(1)] : same(line[0], other[0]) ? [...other.reverse(), ...line.slice(1)] : null;
        if (joined) { line = joined; rest.splice(k, 1); grown = true; break; }
      }
    }
    out.push(line);
  }
  return out;
}

function convert(libraryName, name) {
  const text = readFileSync(join(source, `${libraryName}.pretty`, `${name}.kicad_mod`), 'utf8');
  const fp = parse(text);
  if (fp[0] !== 'footprint' || fp[1] !== name) throw new Error(`${libraryName}:${name} is not the footprint its file name says.`);
  const pads = children(fp, 'pad').map((pad) => {
    const [, number, type, shape] = pad, at = numbers(pad, 'at'), size = numbers(pad, 'size'), drill = child(pad, 'drill');
    if (!['smd', 'thru_hole'].includes(type)) throw new Error(`${name}: pad ${number} is ${type}, which the library does not hold.`);
    if (!['roundrect', 'rect', 'circle', 'oval'].includes(shape)) throw new Error(`${name}: pad ${number} has the shape ${shape}.`);
    if ((at[2] ?? 0) % 180 !== 0) throw new Error(`${name}: pad ${number} is turned by ${at[2]}°.`);
    if (drill && drill.length !== 2) throw new Error(`${name}: pad ${number} has a slotted or offset drill.`);
    const layers = child(pad, 'layers').slice(1);
    if (type === 'smd' ? !layers.includes('F.Cu') : !layers.includes('*.Cu')) throw new Error(`${name}: pad ${number} is on ${layers.join(' ')}.`);
    return { number, at, size, drill: type === 'smd' ? 0 : Number(drill[1]), shape: shape === 'roundrect' ? 'rect' : shape, ...(shape === 'roundrect' ? { corner: Number(numbers(pad, 'roundrect_rratio')[0]) } : {}) };
  });
  if (pads.length !== 2 || pads[0].number !== '1' || pads[1].number !== '2') throw new Error(`${name}: expected pads 1 and 2, found ${pads.map((pad) => pad.number).join(', ')}.`);
  // KiCad puts a through-hole part's origin on pad 1; ours is the middle of the pads, like a surface-mount part's.
  const origin = [r4((pads[0].at[0] + pads[1].at[0]) / 2), r4((pads[0].at[1] + pads[1].at[1]) / 2)];
  const local = ([x, y]) => [r4(x - origin[0]), r4(origin[1] - y)];
  const fab = polylines(fp, 'F.Fab').flat().map(local), court = chain(polylines(fp, 'F.CrtYd')).map((line) => line.map(local));
  const outline = court.find((line) => line.length > 3 && Math.hypot(line[0][0] - line.at(-1)[0], line[0][1] - line.at(-1)[1]) < 1e-3);
  if (!outline || court.length !== 1) throw new Error(`${name}: its courtyard is not one closed outline.`);
  const xs = fab.map((p) => p[0]), ys = fab.map((p) => p[1]);
  const model = child(fp, 'model')?.[1].replace('${KICAD10_3DMODEL_DIR}/', '');
  return {
    description: child(fp, 'descr')?.[1] ?? '',
    mount: child(fp, 'attr')?.[1] === 'smd' ? 'smd' : 'tht',
    origin,
    body: [r4(Math.min(...xs)), r4(Math.min(...ys)), r4(Math.max(...xs)), r4(Math.max(...ys))],
    pads: pads.map((pad) => ({ ...pad, at: local(pad.at) })),
    courtyard: outline.slice(0, -1),
    silk: chain(polylines(fp, 'F.SilkS')).map((line) => line.map(local)),
    ...(model ? { model } : {}),
    sha256: createHash('sha256').update(text).digest('hex'),
  };
}

const wanted = new Map();
for (const file of readdirSync(join(library, 'families')).filter((name) => name.endsWith('.json')).sort()) {
  const family = JSON.parse(readFileSync(join(library, 'families', file), 'utf8'));
  for (const technology of family.technologies) for (const pkg of technology.packages) {
    const [lib, name] = pkg.footprint.split(':');
    if (!wanted.has(lib)) wanted.set(lib, new Set());
    wanted.get(lib).add(name);
  }
}
const version = readFileSync(join(source, 'Resistor_SMD.pretty/R_0603_1608Metric.kicad_mod'), 'utf8').match(/\(version (\d+)\)/)[1];
let count = 0;
for (const [lib, names] of [...wanted].sort(([a], [b]) => a.localeCompare(b))) {
  const footprints = Object.fromEntries([...names].sort().map((name) => [name, convert(lib, name)]));
  count += names.size;
  const out = {
    library: lib,
    source: { project: 'KiCad footprint libraries', url: `https://gitlab.com/kicad/libraries/kicad-footprints/-/tree/master/${lib}.pretty`, author: 'KiCad Library Team', license: 'CC-BY-SA-4.0 WITH KiCad-libraries-exception', licenseUrl: 'https://www.kicad.org/libraries/license/', formatVersion: version },
    notes: 'Converted by scripts/library/import-kicad-footprints.mjs; do not edit by hand. Millimetres, +Y up, origin at the middle of the two pads (origin: that point in KiCad\'s own frame, +Y down). A pad with drill 0 is a surface-mount land on the component side; corner is KiCad\'s round-rectangle ratio. body is the extent of the fabrication outline; silk and courtyard are outlines of the component side.',
    footprints,
  };
  const path = join(library, 'footprints', `${lib}.json`);
  writeFileSync(`${path}.tmp`, `${JSON.stringify(out, null, 1).replace(/\[\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+)\n\s+\]/g, '[$1, $2, $3, $4]')}\n`);
  renameSync(`${path}.tmp`, path);
}
console.log(`Converted ${count} footprints from ${source} into ${join(library, 'footprints')}.`);
