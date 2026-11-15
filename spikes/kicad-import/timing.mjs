// Total read time of both readers over a whole library folder:  node timing.mjs <folder> <.kicad_mod|.kicad_sym> <kicadts dir> <sexpr.mjs>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [dir, ext, ts, sexpr] = process.argv.slice(2);
const { parse } = await import(pathToFileURL(sexpr).href);
const k = await import(pathToFileURL(join(ts, 'dist', 'index.js')).href);
const files = []; const walk = (d) => readdirSync(d).forEach((n) => { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : n.endsWith(ext) && files.push(p); }); walk(dir);
const texts = files.map((f) => readFileSync(f, 'utf8'));
const mb = texts.reduce((n, t) => n + t.length, 0) / 1048576;
let t0 = performance.now(); for (const t of texts) parse(t); const tree = performance.now() - t0;
const fn = ext === '.kicad_mod' ? k.parseKicadMod : k.parseKicadSym;
t0 = performance.now(); let ok = 0; for (const t of texts) { try { fn(t); ok++; } catch {} } const kts = performance.now() - t0;
console.log(JSON.stringify({ ext, files: files.length, mb: Math.round(mb), treeMs: Math.round(tree), kicadtsMs: Math.round(kts), kicadtsRead: ok }));
