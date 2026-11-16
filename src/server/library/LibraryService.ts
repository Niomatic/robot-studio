import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_CATALOG } from '@core/catalog';
import { assemblePackage, packageHolds } from '@core/library/assemble';
import { bearingParts } from '@core/library/bearings';
import { fastenerParts } from '@core/library/fasteners';
import { checkLibrary, sourceAddress } from '@core/library/check';
import { compareVersions, libraryIndex, libraryPackages, packageManifest, setAddedLibraries, type LibraryIndex, type LibraryPackage, type PackageManifest } from '@core/library/packages';
import type { LibrariesState, LibraryOffer, LibrarySource, LibrarySummary } from '@core/protocol';
import type { ProjectStore } from '../store';

const TIMEOUT_MS = 20_000;
const MAX_INDEX_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 32 * 1024 * 1024;
const MAX_SOURCES = 20;
const SOURCES_FILE = '_sources.json';

/** A package as it is kept on disk: what was fetched, word for word, and where from. */
interface Stored {
  source: string;
  manifest: PackageManifest;
  files: Record<string, unknown>;
}

/** Reads JSON from an address, giving up on anything larger than `max` bytes. */
async function getJson(url: URL, max: number): Promise<{ json: unknown; bytes: number }> {
  let response: Response;
  try {
    response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json' } });
  } catch (e) {
    throw new Error(`${url.host} could not be reached (${(e as Error).name === 'TimeoutError' ? 'no answer in time' : (e as Error).message}).`);
  }
  if (!response.ok) throw new Error(`${url.host} answered ${response.status} for ${url.pathname}.`);
  // A redirect must not lead off https (this computer excepted, as for the address itself).
  sourceAddress(response.url || url.toString());
  if (Number(response.headers.get('content-length') ?? 0) > max) throw new Error(`${url.pathname} is larger than the ${Math.round(max / 1024 / 1024)} MB a library file may be.`);
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    bytes += chunk.length;
    if (bytes > max) throw new Error(`${url.pathname} is larger than the ${Math.round(max / 1024 / 1024)} MB a library file may be.`);
    chunks.push(chunk);
  }
  try {
    return { json: JSON.parse(Buffer.concat(chunks).toString('utf8')), bytes };
  } catch {
    throw new Error(`${url.pathname} on ${url.host} is not JSON.`);
  }
}

/**
 * The library packages a person added (brief 148): sources — addresses of an index that lists
 * packages —, what each offers, and the packages that were taken from them, kept in the data
 * folder. A package is data: it is fetched, checked for its form and for every part it makes,
 * and only then written and put in effect. Emits "change".
 *
 * Only a person adds a source (the window); an agent may ask for a package of a source that is
 * already there, which waits for the person's yes (src/server/mcp/libraryTools.ts).
 */
export class LibraryService extends EventEmitter {
  private added: LibraryPackage[] = [];
  private sources: LibrarySource[] = [];
  private problems: string[] = [];
  private readonly dir: string;

  constructor(private readonly store: ProjectStore) {
    super();
    this.dir = join(store.libraryDir, 'packages');
    mkdirSync(this.dir, { recursive: true });
    this.load();
  }

  /** The added packages themselves: what a window needs to make their parts. */
  get data(): LibraryPackage[] {
    return this.added;
  }

  get state(): LibrariesState {
    const made = new Map<unknown, number>();
    for (const part of bearingParts()) made.set(part.series, (made.get(part.series) ?? 0) + 1);
    for (const part of fastenerParts()) made.set(part.family, (made.get(part.family) ?? 0) + 1);
    const installed = libraryPackages().map((pkg): LibrarySummary => {
      const { bearings, fasteners, electrical: _electrical, modules: _modules, builtin, source, ...info } = pkg;
      const count = (tables: unknown[] | undefined) => (tables ?? []).reduce<number>((sum, table) => sum + (made.get(table) ?? 0), 0);
      return { ...info, builtin: builtin === true, ...(source ? { source } : {}), holds: packageHolds(pkg, count(bearings), count(fasteners?.families)) };
    });
    return { installed, sources: this.sources, problems: this.problems };
  }

  // ───────────── what is on disk ─────────────

  private load(): void {
    const good: LibraryPackage[] = [], problems: string[] = [];
    let files: string[] = [];
    try {
      files = readdirSync(this.dir).filter((name) => name.endsWith('.json') && !name.startsWith('_')).sort();
    } catch {
      /* unreadable: treated as empty */
    }
    for (const file of files) {
      try {
        const stored = JSON.parse(readFileSync(join(this.dir, file), 'utf8')) as Stored;
        good.push(this.proven(this.assemble(stored), good));
      } catch (e) {
        problems.push(`${file}: ${(e as Error).message}`);
      }
    }
    try {
      const saved = JSON.parse(readFileSync(join(this.dir, SOURCES_FILE), 'utf8'));
      this.sources = (Array.isArray(saved?.sources) ? saved.sources : []).flatMap((url: unknown) => {
        try {
          return [{ url: sourceAddress(String(url)) }];
        } catch {
          return [];
        }
      });
    } catch {
      this.sources = [];
    }
    this.problems = problems;
    this.apply(good);
  }

  private assemble(stored: Stored): LibraryPackage {
    const manifest = packageManifest(stored?.manifest);
    const pkg = assemblePackage(manifest, (path) => {
      if (!stored.files || !(path in stored.files)) throw new Error('the file is missing.');
      return stored.files[path];
    });
    return { ...pkg, source: String(stored.source ?? '') };
  }

  /** The package with every part it makes checked — which needs it in effect; on a failure the packages are as they were. */
  private proven(pkg: LibraryPackage, others: LibraryPackage[]): LibraryPackage {
    if (libraryPackages().some((own) => own.builtin && own.id === pkg.id)) throw new Error(`"${pkg.name}" ships with Robot Studio under the id ${pkg.id}; it is not added a second time.`);
    setAddedLibraries([...others, pkg]);
    try {
      const { modules } = checkLibrary(pkg);
      // An id is one part: not one of the catalogue's, not one another added library lists.
      const builtin = new Set(BUILTIN_CATALOG.map((def) => def.id)), listed = new Set(others.flatMap((other) => (other.modules ?? []).map((def) => def.id)));
      const taken = modules.filter((def) => builtin.has(def.id));
      if (taken.length) throw new Error(`Library ${pkg.id}: ${taken.slice(0, 3).map((def) => def.id).join(', ')} ${taken.length > 1 ? 'are ids' : 'is an id'} of Robot Studio's own catalogue.`);
      const twice = modules.filter((def, i) => listed.has(def.id) || modules.findIndex((item) => item.id === def.id) !== i);
      if (twice.length) throw new Error(`Library ${pkg.id}: ${twice.slice(0, 3).map((def) => def.id).join(', ')} ${twice.length > 1 ? 'are' : 'is'} already listed — in it, or in another library you added.`);
      return { ...pkg, ...(modules.length ? { modules } : {}) };
    } catch (e) {
      setAddedLibraries(others);
      throw e;
    }
  }

  /** Puts a set of added packages in effect: the parts they make, and the parts they list. */
  private apply(packages: LibraryPackage[]): void {
    this.added = packages;
    setAddedLibraries(packages);
    this.store.setPackageModules(packages.flatMap((pkg) => pkg.modules ?? []));
    this.emit('change');
  }

  private saveSources(): void {
    writeFileSync(join(this.dir, SOURCES_FILE), JSON.stringify({ sources: this.sources.map((source) => source.url) }, null, 2), 'utf8');
  }

  // ───────────── sources ─────────────

  private offers(index: LibraryIndex): LibraryOffer[] {
    return index.packages.map(({ manifest: _manifest, ...info }): LibraryOffer => {
      const have = libraryPackages().find((pkg) => pkg.id === info.id);
      return { ...info, state: !have ? 'new' : have.builtin ? 'builtin' : compareVersions(info.version, have.version) > 0 ? 'update' : 'installed' };
    });
  }

  private async readIndex(url: string): Promise<LibraryIndex> {
    return libraryIndex((await getJson(new URL(url), MAX_INDEX_BYTES)).json);
  }

  /** Reads a source again and says what it offers now. A source that cannot be read keeps its place, with why. */
  async refresh(url: string): Promise<LibrarySource> {
    const at = this.sources.findIndex((source) => source.url === url);
    if (at < 0) throw new Error('That address is not one of the library sources.');
    let next: LibrarySource;
    try {
      const index = await this.readIndex(url);
      next = { url, name: index.name, offers: this.offers(index) };
    } catch (e) {
      next = { url, ...(this.sources[at].name ? { name: this.sources[at].name } : {}), error: (e as Error).message };
    }
    this.sources = this.sources.map((source) => (source.url === url ? next : source));
    this.emit('change');
    return next;
  }

  /** Reads every source again. */
  async refreshAll(): Promise<void> {
    await Promise.all(this.sources.map((source) => this.refresh(source.url)));
  }

  /** Adds a source by what a person typed. It has to answer with an index now: an address that does not is not kept. */
  async addSource(text: string): Promise<LibrarySource> {
    const url = sourceAddress(text);
    if (this.sources.some((source) => source.url === url)) return this.refresh(url);
    if (this.sources.length >= MAX_SOURCES) throw new Error(`There are ${MAX_SOURCES} library sources already; take one out first.`);
    const index = await this.readIndex(url);
    const source: LibrarySource = { url, name: index.name, offers: this.offers(index) };
    this.sources = [...this.sources, source];
    this.saveSources();
    this.emit('change');
    return source;
  }

  /** Forgets a source. The packages that were added from it stay. */
  removeSource(url: string): void {
    this.sources = this.sources.filter((source) => source.url !== url);
    this.saveSources();
    this.emit('change');
  }

  // ───────────── packages ─────────────

  /** What a source offers under an id, read now. */
  async offer(url: string, id: string): Promise<LibraryIndex['packages'][number]> {
    if (!this.sources.some((source) => source.url === url)) throw new Error('That address is not one of the library sources. A person adds a source in the Libraries dialog of the window.');
    const entry = (await this.readIndex(url)).packages.find((item) => item.id === id);
    if (!entry) throw new Error(`That source offers no library "${id}".`);
    return entry;
  }

  /** Fetches a package of a source, checks it whole, keeps it and puts it in effect — also over an older version of itself. */
  async install(url: string, id: string): Promise<LibrarySummary> {
    const entry = await this.offer(url, id);
    const manifestUrl = new URL(entry.manifest, url);
    const manifest = packageManifest((await getJson(manifestUrl, MAX_INDEX_BYTES)).json);
    if (manifest.id !== id) throw new Error(`The source lists "${id}" but its manifest says "${manifest.id}".`);
    const files: Record<string, unknown> = {};
    let total = 0;
    for (const file of manifest.files) {
      const { json, bytes } = await getJson(new URL(file.path, manifestUrl), MAX_FILE_BYTES);
      total += bytes;
      if (total > MAX_PACKAGE_BYTES) throw new Error(`Library ${id} is larger than the ${MAX_PACKAGE_BYTES / 1024 / 1024} MB a library may be.`);
      files[file.path] = json;
    }
    const stored: Stored = { source: url, manifest, files };
    const others = this.added.filter((pkg) => pkg.id !== id);
    let pkg: LibraryPackage;
    try {
      pkg = this.proven(this.assemble(stored), others);
    } catch (e) {
      setAddedLibraries(this.added);
      throw e;
    }
    // Written whole, then renamed: a crash never leaves half a library.
    const path = join(this.dir, `${id}.json`), temp = `${path}.tmp`;
    writeFileSync(temp, JSON.stringify(stored), 'utf8');
    renameSync(temp, path);
    this.apply([...others, pkg]);
    this.sources = this.sources.map((source) => (source.offers ? { ...source, offers: source.offers.map((offer) => (offer.id === id ? { ...offer, state: compareVersions(offer.version, pkg.version) > 0 ? 'update' : 'installed' } : offer)) } : source));
    this.emit('change');
    return this.state.installed.find((item) => item.id === id)!;
  }

  /** Takes an added package out. A project keeps the copies of the parts it uses (its own library folder). */
  remove(id: string): void {
    if (!this.added.some((pkg) => pkg.id === id)) throw new Error(libraryPackages().some((pkg) => pkg.id === id) ? 'That library ships with Robot Studio; it cannot be taken out.' : `There is no added library "${id}".`);
    const path = join(this.dir, `${id}.json`);
    if (existsSync(path)) rmSync(path);
    // The open project may use its parts: it keeps those itself.
    const used = [...new Set(this.store.project.parts.map((part) => part.moduleId))].flatMap((moduleId) => this.store.lookup(moduleId) ?? []);
    this.apply(this.added.filter((pkg) => pkg.id !== id));
    this.store.carryAlso(used);
    this.sources = this.sources.map((source) => (source.offers ? { ...source, offers: source.offers.map((offer) => (offer.id === id ? { ...offer, state: 'new' } : offer)) } : source));
    this.emit('change');
  }
}
