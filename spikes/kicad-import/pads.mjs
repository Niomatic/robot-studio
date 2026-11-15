// The typed pad view (board.mjs) against KiCad's IPC-D-356 export, on every corpus board.
//   node pads.mjs <kicad-cli> <scratch folder>      → <scratch>/pads.json
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kicad } from './kicad.mjs';
import { parse } from './sexpr.mjs';
import { auxOrigin, footprints } from './board.mjs';
import { ipcd356, comparePads } from './ipcd356.mjs';

const [cli, scratch] = process.argv.slice(2);
const k = kicad(cli);
const rows = [];
for (const variant of ['orig', 'canon']) {
  const folder = join(scratch, 'corpus', 'pcb', variant);
  if (!existsSync(folder)) continue;
  for (const name of readdirSync(folder).filter((n) => n.endsWith('.kicad_pcb')).sort()) {
    const file = join(folder, name);
    const tree = parse(readFileSync(file, 'utf8'));
    const origin = auxOrigin(tree);
    const ours = footprints(tree).flatMap((f) => f.pads.map((p) => ({ ...p, ref: f.ref, x: p.x - origin.x, y: p.y - origin.y })));
    const theirs = k.ipcd356(file, join(scratch, 'work', 'pads', variant, `${name}.d356`));
    const row = { variant, name, ...(theirs.error ? { error: theirs.error } : comparePads(ours, ipcd356(theirs.text))) };
    rows.push(row);
    console.log(JSON.stringify(row).slice(0, 400));
  }
}
writeFileSync(join(scratch, 'pads.json'), JSON.stringify(rows, null, 2));
