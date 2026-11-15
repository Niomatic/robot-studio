// What an importer must do after `kicad-cli pcb import --format eagle`: the CLI maps Eagle's layers
// by itself, leaves the ones it cannot map as "UNDEFINED", and KiCad then refuses to load its own
// result ("items were found on undefined layers"). In the KiCad window a dialog asks for the mapping;
// here the mapping is given. Every item on an undefined layer is moved to `layer` (a user layer of the
// board), except a zone, which must lie on copper: it is taken out. Both are listed in the report, so
// nothing changes silently. Only the touched nodes change; the rest of the file stays byte for byte.
//   node mend.mjs <in.kicad_pcb> <out.kicad_pcb> [layer = "User.1"]
import { readFileSync, writeFileSync } from 'node:fs';
import { parse, print, head, isList, first, value, quote } from './sexpr.mjs';

const [input, output, layer = 'User.1'] = process.argv.slice(2);
const tree = parse(readFileSync(input, 'utf8'));
const report = { moved: {}, removed: {} };
const count = (bucket, kind) => { bucket[kind] = (bucket[kind] ?? 0) + 1; };

function mend(list, path) {
  list.items = list.items.filter((node) => {
    if (!isList(node)) return true;
    const kind = path.concat(head(node)).join(' > ');
    const own = first(node, 'layer');
    if (own && value(own.items[1]) === 'UNDEFINED') {
      if (head(node) === 'zone') { count(report.removed, kind); return false; }
      own.items[1] = quote(layer);
      count(report.moved, kind);
    }
    mend(node, head(node) === 'kicad_pcb' ? [] : path.concat(head(node)));
    return true;
  });
}
mend(tree.items[0], []);
writeFileSync(output, print(tree));
console.log(JSON.stringify({ file: input.split(/[\\/]/).pop(), layer, ...report }));
