// Builds the IMP0 corpus in a scratch folder: KiCad's demo boards and schematics, the H1 native
// package, the boards converted from other formats, and for each file KiCad's own saved form
// ("canon", the KiCad 10 format) — checked to be stable, since it is the oracle every reader is
// compared with. Each source folder is given with the prefix its files are named by.
//   node corpus.mjs <kicad-cli> <scratch folder> demo=<kicad demos folder> h1=<H1 package folder> …
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { kicad } from './kicad.mjs';

const [cli, scratch, ...folders] = process.argv.slice(2);
const k = kicad(cli);
const roots = folders.map((arg) => { const at = arg.indexOf('='); return { prefix: `${arg.slice(0, at)}__`, root: arg.slice(at + 1) }; });

function files(dir, ext) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, ext);
    return name.endsWith(ext) ? [path] : [];
  });
}
const named = (root, prefix) => (path) => ({ path, name: `${prefix}${relative(root, path).replaceAll('\\', '/').replaceAll('/', '__')}` });

const sources = {
  pcb: roots.flatMap(({ prefix, root }) => files(root, '.kicad_pcb').map(named(root, prefix))),
  sch: roots.flatMap(({ prefix, root }) => files(root, '.kicad_sch').map(named(root, prefix))),
};

const rows = [];
for (const [kind, list] of Object.entries(sources)) {
  for (const { path, name } of list) {
    const orig = join(scratch, kind, 'orig', name);
    mkdirSync(join(scratch, kind, 'orig'), { recursive: true });
    copyFileSync(path, orig);
    const once = k.canonical(orig, join(scratch, kind, 'canon'), kind);
    const twice = once.ok ? k.canonical(once.file, join(scratch, kind, 'canon2'), kind) : once;
    const stable = once.ok && twice.ok && readFileSync(once.file).equals(readFileSync(twice.file));
    const row = { kind, name, kb: Math.round(statSync(path).size / 1024), canonical: once.ok, stable, saveMs: once.ms, error: once.error };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
}
writeFileSync(join(scratch, 'corpus.json'), JSON.stringify(rows, null, 2));
