// IMP0: the readers against KiCad, on the corpus built by corpus.mjs.
//   node compare.mjs <part: pcb|sch|fp|sym> <kicadts dir> <kicad-cli> <scratch folder> [<library folder>]
// For every file and every candidate: does it read, how long it takes, and does what it writes back
// give KiCad the same content — KiCad loads it and saves it, and that text must equal KiCad's own
// saved form of the original (corpus "canon"). The pads are checked by pads.mjs. Results go to
// <scratch>/<part>.json; one line per file is printed as it runs.
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kicad } from './kicad.mjs';
import { parse, print, format } from './sexpr.mjs';

const [part, kicadtsDir, cli, scratch, libraries] = process.argv.slice(2);
const k = kicad(cli);
const ts = await import(pathToFileURL(join(kicadtsDir, 'dist', 'index.js')).href);
const work = join(scratch, 'work', part);
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

const quoteFix = (text) => text.replace(/\(generator_version ([^"()\s]+)\)/g, '(generator_version "$1")');
const timed = (fn) => { const t0 = performance.now(); const value = fn(); return [value, Math.round(performance.now() - t0)]; };
/**
 * KiCad's save puts the items of a file in an order of its own, which differs from save to save
 * (measured: corpus.mjs), so two saved forms are compared as the same items, each in KiCad's text.
 */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
function same(a, b, source = '') {
  if (!existsSync(a) || !existsSync(b)) return false;
  const left = readFileSync(a, 'utf8'), right = readFileSync(b, 'utf8');
  if (left === right) return true;
  // KiCad gives an item a new random uuid at every load when the file it read had none (our own
  // generated boards): those uuids are not part of the content.
  const known = new Set(source.match(UUID) ?? []);
  const plain = (text) => text.replace(UUID, (id) => (known.has(id) ? id : 'uuid-made-by-kicad'));
  const items = (text) => parse(plain(text)).items[0].items.slice(1).map((n) => format({ items: [n] })).sort();
  const x = items(left), y = items(right);
  return x.length === y.length && x.every((item, i) => item === y[i]);
}

/** KiCad's saved form of `text` (written as `name` in `folder`) equals `reference`. */
function keeps(text, name, folder, reference, kind, source) {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, name);
  writeFileSync(file, text);
  const saved = k.canonical(file, join(folder, 'saved'), kind);
  if (!saved.ok) return { ok: false, error: saved.error };
  return { ok: same(saved.file, reference, source) };
}

function documents(kind) {
  const rows = [];
  // The reference is KiCad's save of the very file read: for an original its first save, for a
  // saved form its second (a first save is not always where KiCad's own saving settles).
  for (const [variant, saved] of [['orig', 'canon'], ['canon', 'canon2']]) {
    const folder = join(scratch, 'corpus', kind, variant);
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).filter((n) => n.endsWith(`.kicad_${kind}`)).sort()) {
      const reference = join(scratch, 'corpus', kind, saved, name);
      if (existsSync(reference)) rows.push({ variant, name, file: join(folder, name), reference });
    }
  }
  return rows;
}

function runDocuments(kind) {
  const tsParse = kind === 'pcb' ? ts.parseKicadPcb : ts.parseKicadSch;
  const out = [];
  for (const doc of documents(kind)) {
    const text = readFileSync(doc.file, 'utf8');
    const row = { variant: doc.variant, name: doc.name, kb: Math.round(text.length / 1024) };
    const dir = join(work, doc.variant, doc.name.replace(/\W+/g, '_'));

    // (b) the generic lossless tree
    try {
      const [tree, ms] = timed(() => parse(text));
      row.tree = { readMs: ms, exact: print(tree) === text, formatted: keeps(format(tree), doc.name, join(dir, 'tree'), doc.reference, kind, text) };
    } catch (error) { row.tree = { error: String(error.message).slice(0, 200) }; }

    // (a) kicadts 0.0.53, as pinned, and with its quoting bug patched
    try {
      const [doc2, ms] = timed(() => tsParse(text));
      const written = doc2.getString();
      row.kicadts = { readMs: ms, asIs: keeps(written, doc.name, join(dir, 'kicadts'), doc.reference, kind, text), quoteFixed: keeps(quoteFix(written), doc.name, join(dir, 'kicadts-fixed'), doc.reference, kind, text) };
    } catch (error) { row.kicadts = { error: String(error.message).slice(0, 200) }; }

    out.push(row);
    console.log(JSON.stringify(row));
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

/** Library files: every one read and printed back; KiCad's saved form checked on a sample of libraries. */
function runLibraries(kind) {
  const ext = kind === 'fp' ? '.kicad_mod' : '.kicad_sym';
  const tsParse = kind === 'fp' ? ts.parseKicadMod : ts.parseKicadSym;
  const all = [];
  const walk = (dir) => readdirSync(dir).forEach((name) => { const p = join(dir, name); statSync(p).isDirectory() ? walk(p) : name.endsWith(ext) && all.push(p); });
  walk(libraries);
  const totals = { files: all.length, mb: 0, tree: { read: 0, exact: 0, ms: 0, failures: [] }, kicadts: { read: 0, ms: 0, failures: {} } };
  for (const file of all) {
    const text = readFileSync(file, 'utf8');
    totals.mb += text.length / 1048576;
    try { const [tree, ms] = timed(() => parse(text)); totals.tree.read++; totals.tree.ms += ms; if (print(tree) === text) totals.tree.exact++; else totals.tree.failures.push(basename(file)); }
    catch (error) { totals.tree.failures.push(`${basename(file)}: ${error.message}`); }
    try { const [, ms] = timed(() => tsParse(text)); totals.kicadts.read++; totals.kicadts.ms += ms; }
    catch (error) { const why = String(error.message).slice(0, 90); totals.kicadts.failures[why] = (totals.kicadts.failures[why] ?? 0) + 1; }
  }
  totals.mb = Math.round(totals.mb);
  totals.tree.failures = totals.tree.failures.slice(0, 10);

  // KiCad's own saved form, on a sample of libraries: the original, our layout of the tree, kicadts.
  const sample = kind === 'fp'
    ? ['Package_QFP', 'Package_DFN_QFN', 'Package_BGA', 'Package_SO', 'Resistor_SMD', 'Capacitor_SMD', 'Connector_PinHeader_2.54mm', 'RF_Module', 'Crystal', 'MountingHole'].map((n) => `${n}.pretty`)
    : ['Device', 'MCU_ST_STM32F4', 'Connector_Generic', 'power', 'Interface_UART', 'Regulator_Linear', 'RF_Module', 'Sensor_Motion', 'Driver_Motor', 'Transistor_FET'].map((n) => `${n}.kicad_sym`);
  const checked = { libraries: 0, files: 0, tree: 0, kicadts: 0, kicadtsFixed: 0 };
  for (const lib of sample) {
    const source = join(libraries, lib);
    if (!existsSync(source)) continue;
    checked.libraries++;
    // Each variant is a writable copy of the library, rewritten by one candidate, then saved by KiCad in place.
    const variant = (name, transform) => {
      const target = join(work, name, lib);
      cpSync(source, target, { recursive: true });
      const files = kind === 'fp' ? readdirSync(target).filter((f) => f.endsWith(ext)).map((f) => join(target, f)) : [target];
      for (const f of files) {
        chmodSync(f, 0o666); // the installed libraries are read-only, and so is a plain copy of them
        try { writeFileSync(f, transform(readFileSync(f, 'utf8'))); } catch { writeFileSync(f, ''); }
      }
      const result = k.resave(target, kind);
      return { files, saved: result.ok ? target : undefined };
    };
    const original = variant('orig', (t) => t);
    const tree = variant('tree', (t) => format(parse(t)));
    const kts = variant('kicadts', (t) => tsParse(t).getString());
    const fixed = variant('kicadts-fixed', (t) => quoteFix(tsParse(t).getString()));
    const savedFiles = (v) => (kind === 'fp' ? original.files.map((f) => (v.saved ? join(v.saved, basename(f)) : '')) : [v.saved ?? '']);
    const ref = savedFiles(original);
    const sourceText = (i) => readFileSync(kind === 'fp' ? join(source, basename(original.files[i])) : source, 'utf8');
    const count = (v) => savedFiles(v).filter((f, i) => f && ref[i] && same(f, ref[i], sourceText(i))).length;
    const row = { lib, files: ref.length, tree: count(tree), kicadts: count(kts), kicadtsFixed: count(fixed), kicadSaved: { orig: !!original.saved, tree: !!tree.saved, kicadts: !!kts.saved, kicadtsFixed: !!fixed.saved } };
    (checked.perLibrary ??= []).push(row);
    checked.files += row.files;
    checked.tree += row.tree;
    checked.kicadts += row.kicadts;
    checked.kicadtsFixed += row.kicadtsFixed;
  }
  return { ...totals, kicadSavedForm: checked };
}

const result = part === 'pcb' || part === 'sch' ? runDocuments(part) : runLibraries(part);
writeFileSync(join(scratch, `${part}.json`), JSON.stringify(result, null, 2));
if (!Array.isArray(result)) console.log(JSON.stringify(result));
