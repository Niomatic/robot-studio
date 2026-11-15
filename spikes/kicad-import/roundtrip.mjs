// Superseded by compare.mjs (2026-11-15): kept as the record of the first look. Its oracle, KiCad's
// board statistics, is unsound: they depend on the project file beside the board (README).
// Spike: does kicadts read a real KiCad 10 board and write it back without loss?
// For each demo board: parse, count items, re-serialise, and let kicad-cli compare
// the board statistics and DRC counts of the original and the round-tripped file.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [kicadtsDir, kicadCli, demos, outDir] = process.argv.slice(2);
const { KicadPcb } = await import(pathToFileURL(join(kicadtsDir, 'dist', 'index.js')).href);
mkdirSync(outDir, { recursive: true });

function boards(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return boards(path);
    return name.endsWith('.kicad_pcb') ? [path] : [];
  });
}

function stats(file, tag) {
  const out = join(outDir, `${basename(file)}.${tag}.json`);
  try {
    execFileSync(kicadCli, ['pcb', 'export', 'stats', '--format', 'json', '-o', out, file], { stdio: 'pipe', timeout: 120000 });
    return JSON.parse(readFileSync(out, 'utf8'));
  } catch (error) { return { error: String(error.stderr || error.message).slice(0, 200) }; }
}

function drc(file, tag) {
  const out = join(outDir, `${basename(file)}.${tag}.drc.json`);
  try {
    execFileSync(kicadCli, ['pcb', 'drc', '--format', 'json', '--severity-all', '-o', out, file], { stdio: 'pipe', timeout: 300000 });
  } catch { /* violations give a non-zero exit only with --exit-code-violations */ }
  try {
    const report = JSON.parse(readFileSync(out, 'utf8'));
    return { violations: report.violations?.length ?? 0, unconnected: report.unconnected_items?.length ?? 0 };
  } catch (error) { return { error: String(error.message).slice(0, 120) }; }
}

const strip = (s) => JSON.stringify(s, (key, value) => (key === 'date' || key === 'source' || key === 'file' ? undefined : value));
const rows = [];
for (const file of boards(demos)) {
  const text = readFileSync(file, 'utf8');
  const row = { board: basename(file), kb: Math.round(text.length / 1024) };
  try {
    const t0 = performance.now();
    const pcb = KicadPcb.parse(text)[0];
    row.parseMs = Math.round(performance.now() - t0);
    Object.assign(row, {
      footprints: pcb.footprints.length, pads: pcb.footprints.reduce((n, f) => n + (f.fpPads?.length ?? f.pads?.length ?? 0), 0),
      segments: pcb.segments.length, arcs: pcb.arcs.length, vias: pcb.vias.length, zones: pcb.zones.length,
      other: pcb.otherChildren.length, otherKinds: [...new Set(pcb.otherChildren.map((c) => c.token))].join(' '),
    });
    const copy = join(outDir, basename(file));
    let written = pcb.getString();
    // Known writer bug seen in the first run: generator_version is written unquoted.
    if (process.env.FIX) written = written.replace(/\(generator_version ([^"()\s]+)\)/g, '(generator_version "$1")');
    writeFileSync(copy, written);
    const a = stats(file, 'orig'), b = stats(copy, 'copy');
    row.statsEqual = !a.error && !b.error && strip(a) === strip(b);
    if (a.error || b.error) row.statsError = a.error || b.error;
    if (!row.statsEqual && !row.statsError) row.statsDiff = Object.keys(a).filter((k) => strip(a[k]) !== strip(b[k])).join(' ');
    if (process.env.DRC) { row.drcOrig = drc(file, 'orig'); row.drcCopy = drc(copy, 'copy'); }
  } catch (error) { row.error = String(error.message).slice(0, 200); }
  rows.push(row);
  console.log(JSON.stringify(row));
}
