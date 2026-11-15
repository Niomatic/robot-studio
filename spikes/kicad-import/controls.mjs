// Negative controls for the oracle of compare.mjs: an edit of one number by 0.001 must be seen,
// in a board (a pad moved by 1 µm) and in a schematic (a wire end moved by 1 µm), and an edit through
// the tree must change nothing but that number.
//   node controls.mjs <kicad-cli> <scratch folder>
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { kicad } from './kicad.mjs';
import { parse, print, lists, first, rawOf } from './sexpr.mjs';

const [cli, scratch] = process.argv.slice(2);
const k = kicad(cli);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const items = (text) => parse(text).items[0].items.slice(1).map((n) => print({ items: [n], close: '' }).replace(/\s+/g, ' ')).sort();
const sameItems = (a, b) => { const x = items(a), y = items(b); return x.length === y.length && x.every((v, i) => v === y[i]); };

function control(kind, name, find) {
  const source = join(scratch, 'corpus', kind, 'canon', name);
  const reference = join(scratch, 'corpus', kind, 'canon2', name);
  if (!existsSync(source)) return { name, error: 'not in corpus' };
  const text = readFileSync(source, 'utf8');
  const tree = parse(text);
  const at = find(tree.items[0]);
  const before = rawOf(at.items[1]);
  at.items[1] = String(Number(before) + 0.001);
  const edited = print(tree);
  let prefix = 0, suffix = 0;
  while (prefix < text.length && text[prefix] === edited[prefix]) prefix++;
  while (suffix < text.length - prefix && text[text.length - 1 - suffix] === edited[edited.length - 1 - suffix]) suffix++;
  const changedChars = { removed: text.slice(prefix, text.length - suffix), written: edited.slice(prefix, edited.length - suffix) };
  const dir = join(scratch, 'work', 'controls', kind);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), edited);
  const saved = k.canonical(join(dir, name), join(dir, 'saved'), kind);
  const seen = !sameItems(readFileSync(saved.file, 'utf8'), readFileSync(reference, 'utf8'));
  return { kind, name, edited: `${before} → ${Number(before) + 0.001}`, charactersChanged: changedChars, kicadLoaded: saved.ok, differenceSeen: seen };
}

const results = [
  control('pcb', 'h1__robot.kicad_pcb', (board) => first(lists(board, 'footprint').flatMap((f) => lists(f, 'pad'))[0], 'at')),
  control('sch', 'demo__ecc83__ecc83-pp.kicad_sch', (sheet) => first(first(lists(sheet, 'wire')[0], 'pts'), 'xy')),
];
for (const r of results) console.log(JSON.stringify(r));
writeFileSync(join(scratch, 'controls.json'), JSON.stringify(results, null, 2));
