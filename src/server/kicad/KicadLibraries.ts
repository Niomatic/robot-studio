import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { kicadFootprint, kicadModule, kicadSymbol, rankFootprints, type KicadSymbol } from '@core/kicadLibrary';
import { child, children, isList, parseSx } from '@core/kicadSexpr';
import type { ModuleDef } from '@core/types';
import type { Jobs } from '../jobs/Jobs';
import { locateKicad } from './locator';

/** One symbol of KiCad's libraries as the index knows it: enough to find it, without reading its file again. */
export interface KicadSymbolEntry { library: string; name: string; description: string; keywords: string; footprint: string; reference: string }

const property = (block: string, key: string) => {
  const match = new RegExp(`\\(property "${key}" "((?:[^"\\\\]|\\\\.)*)"`).exec(block);
  return match ? match[1].replace(/\\(.)/g, '$1') : '';
};

/**
 * KiCad's symbol and footprint libraries as the person's KiCad installs them (brief 166, S3d): searched by name, description and
 * keywords, a symbol made into a module of this project with the footprint chosen for it. Nothing is copied from KiCad but what
 * a part that is added needs; the libraries are read where KiCad keeps them, and indexed once, in the background.
 */
export class KicadLibraries {
  private index: Promise<KicadSymbolEntry[]> | null = null;
  private footprints: Promise<Map<string, string[]>> | null = null;
  private share: Promise<string | null> | null = null;

  constructor(private jobs: Jobs, private toolsDir?: string) {}

  /** Where KiCad keeps its libraries: beside its command-line tool (…/bin/kicad-cli → …/share/kicad). */
  root(): Promise<string | null> {
    this.share ??= (async () => {
      const own = process.env.ROBOT_STUDIO_KICAD_SHARE;
      if (own) return existsSync(join(own, 'symbols')) ? own : null;
      const cli = await locateKicad(this.toolsDir);
      if (!cli.path) return null;
      const share = resolve(dirname(cli.path), '..', 'share', 'kicad');
      return existsSync(join(share, 'symbols')) ? share : null;
    })();
    return this.share;
  }

  private async need(): Promise<string> {
    const root = await this.root();
    if (!root) throw new Error('KiCad\'s libraries were not found on this computer: KiCad 9 or newer installs them beside kicad-cli.');
    return root;
  }

  /** Every symbol of every library, read once (some 250 MB of text) as a background job. */
  symbols(): Promise<KicadSymbolEntry[]> {
    this.index ??= this.jobs.run({ key: 'kicad.libraries', label: 'Reading KiCad\'s symbol libraries', place: 'schematic' }, async (job) => {
      const root = await this.need();
      const files = (await readdir(join(root, 'symbols'))).filter((name) => name.endsWith('.kicad_sym')).sort();
      const out: KicadSymbolEntry[] = [];
      for (const [i, file] of files.entries()) {
        job.progress(i / files.length, file.replace('.kicad_sym', ''));
        const text = await readFile(join(root, 'symbols', file), 'utf8'), library = file.replace('.kicad_sym', '');
        // A top-level symbol starts a line of its own, one tab in; its block runs to the next.
        const starts = [...text.matchAll(/\n\t\(symbol "((?:[^"\\]|\\.)*)"/g)];
        starts.forEach((match, k) => {
          const block = text.slice(match.index!, starts[k + 1]?.index ?? text.length);
          out.push({ library, name: match[1], description: property(block, 'Description'), keywords: property(block, 'ki_keywords'), footprint: property(block, 'Footprint'), reference: property(block, 'Reference') });
        });
      }
      return out;
    }).catch((error) => { this.index = null; throw error; });
    return this.index;
  }

  /** The symbols that hold every word asked for, the closest names first. */
  async search(query: string, limit = 60): Promise<{ total: number; symbols: KicadSymbolEntry[] }> {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return { total: 0, symbols: [] };
    const all = await this.symbols();
    const found = all.filter((entry) => {
      const text = `${entry.library}:${entry.name} ${entry.description} ${entry.keywords}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    const name = words.join(' ');
    const rank = (entry: KicadSymbolEntry) => { const n = entry.name.toLowerCase(); return n === name ? 0 : n.startsWith(name) ? 1 : n.includes(name) ? 2 : 3; };
    found.sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length || a.name.localeCompare(b.name));
    return { total: found.length, symbols: found.slice(0, limit) };
  }

  /**
   * The footprints of KiCad's libraries whose Library:Name holds every word asked for (brief 166, S3e): one named with as many
   * pads as `pins` first, then the plainest — the shortest name.
   */
  async searchFootprints(query: string, pins?: number, limit = 80): Promise<{ total: number; footprints: string[] }> {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return { total: 0, footprints: [] };
    const count = pins ? new RegExp(`[-_x]${pins}(?![0-9])`) : null, found: string[] = [];
    for (const [library, names] of await this.allFootprints()) for (const name of names) {
      const id = `${library}:${name}`, text = id.toLowerCase();
      if (words.every((word) => text.includes(word))) found.push(id);
    }
    const rank = (id: string) => (count && count.test(id.slice(id.indexOf(':') + 1)) ? 0 : 1);
    found.sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b));
    return { total: found.length, footprints: found.slice(0, limit) };
  }

  /** Every footprint of every library, by library: names only. */
  private allFootprints(): Promise<Map<string, string[]>> {
    this.footprints ??= (async () => {
      const root = await this.need(), dir = join(root, 'footprints');
      const out = new Map<string, string[]>();
      for (const lib of (await readdir(dir)).filter((name) => name.endsWith('.pretty')).sort()) {
        out.set(lib.replace('.pretty', ''), (await readdir(join(dir, lib))).filter((name) => name.endsWith('.kicad_mod')).map((name) => name.replace('.kicad_mod', '')).sort());
      }
      return out;
    })().catch((error) => { this.footprints = null; throw error; });
    return this.footprints;
  }

  /** One symbol, read whole from its library. */
  async symbol(library: string, name: string): Promise<KicadSymbol> {
    if (!/^[A-Za-z0-9_.+-]+$/.test(library)) throw new Error(`There is no KiCad library ${library}.`);
    const file = join(await this.need(), 'symbols', `${library}.kicad_sym`);
    if (!existsSync(file)) throw new Error(`There is no KiCad library ${library}.`);
    return kicadSymbol(parseSx(await readFile(file, 'utf8')), library, name);
  }

  /** What is known of a symbol before it is added: its pins, units and footprint, and the footprints its filters allow. */
  async details(library: string, name: string): Promise<{ symbol: Omit<KicadSymbol, 'pins'> & { pins: number }; footprints: string[]; more: number }> {
    const symbol = await this.symbol(library, name);
    const all = await this.allFootprints();
    const pins = new Set(symbol.pins.map((pin) => pin.number)).size;
    // Its own footprint first, then those its filters allow, likeliest first.
    const list = [...new Set([...(symbol.footprint ? [symbol.footprint] : []), ...rankFootprints(all, symbol.filters, pins)])];
    const { pins: _pins, ...rest } = symbol;
    return { symbol: { ...rest, pins }, footprints: list.slice(0, 200), more: Math.max(0, list.length - 200) };
  }

  /** The symbol as a module of this project, with the footprint chosen (its own when none is named; none when it has none). */
  async module(library: string, name: string, footprint?: string | null): Promise<{ module: ModuleDef; warnings: string[] }> {
    const symbol = await this.symbol(library, name);
    const chosen = footprint === null ? '' : footprint ?? symbol.footprint;
    if (!chosen) return { module: kicadModule(symbol), warnings: ['No footprint was chosen: the part is on the schematic, and has no pads on a board until one is.'] };
    const fp = await this.footprint(chosen);
    if (typeof fp === 'string') throw new Error(fp);
    return { module: kicadModule(symbol, fp), warnings: fp.warnings.map((warning) => `${fp.name}: ${warning}.`) };
  }

  /**
   * A footprint named Library:Name, as this project's pads: from a KiCad project's own footprint libraries when its fp-lib-table
   * names that library, else from KiCad's. When it cannot be read, why — in words a person can act on.
   */
  async footprint(id: string, projectDir?: string): Promise<ReturnType<typeof kicadFootprint> | string> {
    const at = id.indexOf(':'), lib = id.slice(0, at), item = id.slice(at + 1);
    if (at < 1 || !item || /[\\/]/.test(item) || !/^[A-Za-z0-9_.+ -]+$/.test(lib)) return `A footprint is named Library:Name, as KiCad names it: ${id} is not.`;
    const own = projectDir ? (await projectFootprintLibraries(projectDir, await this.root())).get(lib) : undefined;
    const file = join(own ?? join(await this.need(), 'footprints', `${lib}.pretty`), `${item}.kicad_mod`);
    if (!existsSync(file)) return `KiCad has no footprint ${id}: parts with it have no pads yet.`;
    try {
      return kicadFootprint(parseSx(await readFile(file, 'utf8')), item);
    } catch (error) {
      return `${(error as Error).message} Parts with ${id} have no pads yet.`;
    }
  }
}

/** The footprint libraries a KiCad project names in its own fp-lib-table, by name: their folders, KiCad's path variables resolved. */
async function projectFootprintLibraries(projectDir: string, share: string | null): Promise<Map<string, string>> {
  const out = new Map<string, string>(), table = join(projectDir, 'fp-lib-table');
  if (!existsSync(table)) return out;
  const root = parseSx(await readFile(table, 'utf8')).find(isList);
  for (const lib of children(root ?? [], 'lib')) {
    const name = String(child(lib, 'name')?.[1] ?? ''), uri = String(child(lib, 'uri')?.[1] ?? '');
    // ${VAR}, or $(VAR) as older projects write it. A variable left unresolved (one of the person's own, or KiCad's when its
    // libraries are not here) leaves the library out.
    const path = uri.replace(/\$[{(]KIPRJMOD[})]/g, projectDir).replace(/\$[{(]KICAD\d*_FOOTPRINT_DIR[})]/g, (found) => share ? join(share, 'footprints') : found);
    if (name && !/\$[{(]/.test(path)) out.set(name, resolve(projectDir, path));
  }
  return out;
}
