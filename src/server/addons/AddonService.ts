import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ADDON_HOST, OWN_SOURCE, addonIndex, addonLinks, addonManifest, addonPath, type AddonIndex, type AddonIndexEntry, type AddonManifest, type AddonOffer, type AddonSource, type AddonSummary, type AddonsState } from '@core/addons';
import type { FoundPrinter } from '@core/discovery';
import { sourceAddress } from '@core/library/check';
import { compareVersions } from '@core/library/packages';
import { setAddonLinks } from '@core/printerLink';
import type { Jobs } from '../jobs/Jobs';
import type { AddonHost, PrinterLinkDriver } from './host';

const TIMEOUT_MS = 30_000;
const MAX_INDEX_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_ADDON_BYTES = 128 * 1024 * 1024;
const MAX_SOURCES = 20;
const SOURCES_FILE = '_sources.json';
const FROM_FILE = '_installed.json';

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** An add-on whose code is running. */
interface Loaded {
  manifest: AddonManifest;
  source: string;
  links: Map<string, PrinterLinkDriver>;
}

/**
 * The add-ons of this computer (brief 200): what is offered — by the folder of add-ons that came beside the app
 * and by the addresses the person added —, what is installed in the data folder, and the code of the installed
 * ones, loaded and running. An add-on is code that runs on this computer with the studio's own rights: it is
 * installed by the person, in the window, or by an agent's request after the person's yes (mcp/addonTools.ts);
 * an agent never gives an address. Every file is held to the size and SHA-256 its manifest gives before anything
 * is written, and again before it is loaded. Emits "change".
 */
export class AddonService extends EventEmitter {
  private readonly dir: string;
  private loaded = new Map<string, Loaded>();
  /** Installed add-ons that could not be loaded, with why. */
  private broken = new Map<string, { manifest?: AddonManifest; source: string; problem: string }>();
  private sources: AddonSource[] = [];
  private offered: AddonOffer[] = [];
  private loads = 0;
  private ready: Promise<void> | null = null;

  constructor(dataDir: string, private readonly jobs: Jobs, private readonly ownDir = join(process.cwd(), 'addons')) {
    super();
    this.dir = join(dataDir, 'addons');
    mkdirSync(this.dir, { recursive: true });
    try {
      const saved = JSON.parse(readFileSync(join(this.dir, SOURCES_FILE), 'utf8'));
      this.sources = (Array.isArray(saved?.sources) ? saved.sources : []).flatMap((url: unknown) => {
        try {
          return [{ id: sourceAddress(String(url)) }];
        } catch {
          return [];
        }
      });
    } catch {
      /* no sources yet */
    }
  }

  /** Loads every installed add-on, once; later calls wait for the same start. */
  start(): Promise<void> {
    this.ready ??= (async () => {
      let ids: string[] = [];
      try {
        ids = readdirSync(this.dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !/\.(new|old)$/.test(entry.name)).map((entry) => entry.name);
      } catch {
        /* unreadable: nothing installed */
      }
      for (const id of ids.sort()) await this.load(id).catch(() => undefined);
      // What came beside the app is offered at once; what the addresses offer is read beside it, and shown when it is there.
      await this.refresh(false).catch(() => this.changed());
      if (this.sources.length) void this.refresh().catch(() => undefined);
    })();
    return this.ready;
  }

  get state(): AddonsState {
    const summary = (manifest: AddonManifest, source: string, problem?: string): AddonSummary => {
      const { format: _format, formatVersion: _version, host: _host, main: _main, files, ...info } = manifest;
      return { ...info, source, bytes: files.reduce((sum, file) => sum + file.bytes, 0), loaded: !problem, ...(problem ? { problem } : {}) };
    };
    const installed = [...[...this.loaded.values()].map((addon) => summary(addon.manifest, addon.source)), ...[...this.broken].map(([id, addon]) => (addon.manifest ? summary(addon.manifest, addon.source, addon.problem) : { id, name: id, version: '0.0.0', description: 'An add-on that cannot be read.', source: addon.source, bytes: 0, provides: {}, loaded: false, problem: addon.problem }))];
    return { installed: installed.sort((a, b) => a.name.localeCompare(b.name)), offers: this.offered, sources: [...(existsSync(join(this.ownDir, 'index.json')) ? [{ id: OWN_SOURCE, name: 'Beside Robot Studio' }] : []), ...this.sources] };
  }

  /** The driver of a kind of printer link, when an installed add-on brings it. */
  linkDriver(kind: string): PrinterLinkDriver | undefined {
    for (const addon of this.loaded.values()) if (addon.links.has(kind)) return addon.links.get(kind);
    return undefined;
  }

  /** What the installed add-ons find on the local network, each asked for `waitMs`: one that fails or hangs finds nothing. */
  finders(): ((waitMs: number) => Promise<FoundPrinter[]>)[] {
    return [...this.loaded.values()].flatMap((addon) => [...addon.links.values()]).flatMap((driver) =>
      driver.find
        ? [
            (waitMs: number) =>
              Promise.race([
                Promise.resolve().then(() => driver.find!(waitMs)).then((found) => (Array.isArray(found) ? found.filter((p) => p?.kind === driver.kind && typeof p.name === 'string' && typeof p.address === 'string').slice(0, 50) : [])),
                new Promise<FoundPrinter[]>((done) => setTimeout(() => done([]), waitMs + 2000).unref?.()),
              ]).catch(() => []),
          ]
        : [],
    );
  }

  private changed(): void {
    // The kinds of link the running add-ons bring are in effect on the server as they are in every window.
    setAddonLinks(addonLinks(this.state));
    this.emit('change');
  }

  // ───────────── sources ─────────────

  /** Reads a file of a source: of the folder beside the app, or of an address — never beyond either. */
  private async read(source: string, path: string, max: number): Promise<Buffer> {
    if (!addonPath(path)) throw new Error(`"${path}" is not a path inside the source.`);
    if (source === OWN_SOURCE) {
      const file = resolve(this.ownDir, ...path.split('/'));
      if (!file.startsWith(resolve(this.ownDir) + sep)) throw new Error(`"${path}" leaves the folder of add-ons.`);
      const bytes = readFileSync(file);
      if (bytes.length > max) throw new Error(`${path} is larger than the ${Math.round(max / 1024 / 1024)} MB a file of an add-on may be.`);
      return bytes;
    }
    const url = new URL(path, source);
    let response: Response;
    try {
      response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      throw new Error(`${url.host} could not be reached (${(e as Error).name === 'TimeoutError' ? 'no answer in time' : (e as Error).message}).`);
    }
    if (!response.ok) throw new Error(`${url.host} answered ${response.status} for ${url.pathname}.`);
    // A redirect must not lead off https (this computer excepted, as for the address itself).
    sourceAddress(response.url || url.toString());
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      bytes += chunk.length;
      if (bytes > max) throw new Error(`${url.pathname} is larger than the ${Math.round(max / 1024 / 1024)} MB a file of an add-on may be.`);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  private async index(source: string): Promise<AddonIndex> {
    const bytes = await this.read(source, source === OWN_SOURCE ? 'index.json' : posix.basename(new URL(source).pathname), MAX_INDEX_BYTES);
    try {
      return addonIndex(JSON.parse(bytes.toString('utf8')));
    } catch (e) {
      throw new Error(e instanceof SyntaxError ? 'Its index is not JSON.' : (e as Error).message);
    }
  }

  private offer(source: string, entry: AddonIndexEntry): AddonOffer {
    const { manifest: _manifest, ...info } = entry;
    const have = this.loaded.get(entry.id)?.manifest ?? this.broken.get(entry.id)?.manifest;
    return { ...info, source, state: !have ? 'new' : compareVersions(entry.version, have.version) > 0 ? 'update' : 'installed' };
  }

  /**
   * Reads the sources again: what each offers now. A source that cannot be read keeps its place, with why.
   * Without `network` only the folder beside the app is read, and what the addresses offered before stays.
   */
  async refresh(network = true): Promise<AddonsState> {
    const all = [...(existsSync(join(this.ownDir, 'index.json')) ? [OWN_SOURCE] : []), ...(network ? this.sources.map((source) => source.id) : [])];
    const read = await Promise.all(all.map(async (id) => this.index(id).then((index) => ({ id, index }), (error: Error) => ({ id, error: error.message }))));
    this.sources = this.sources.map((source) => {
      const got = read.find((r) => r.id === source.id);
      if (!got) return source;
      return 'index' in got ? { id: source.id, name: got.index.name } : { id: source.id, ...(source.name ? { name: source.name } : {}), error: got.error };
    });
    // An add-on two sources offer is offered once: by the first that lists it.
    const seen = new Set<string>();
    const fresh = read.flatMap((r) => ('index' in r ? r.index.addons.flatMap((entry) => (seen.has(entry.id) ? [] : (seen.add(entry.id), [this.offer(r.id, entry)]))) : []));
    this.offered = [...fresh, ...(network ? [] : this.offered.filter((offer) => offer.source !== OWN_SOURCE && !seen.has(offer.id)))];
    this.changed();
    return this.state;
  }

  /** Adds a source by what a person typed. It has to answer with an index now: an address that does not is not kept. */
  async addSource(text: string): Promise<AddonsState> {
    const url = sourceAddress(text);
    if (!this.sources.some((source) => source.id === url)) {
      if (this.sources.length >= MAX_SOURCES) throw new Error(`There are ${MAX_SOURCES} sources of add-ons already; take one out first.`);
      const index = await this.index(url);
      this.sources = [...this.sources, { id: url, name: index.name }];
      this.saveSources();
    }
    return this.refresh();
  }

  /** Forgets a source. The add-ons that were installed from it stay. */
  removeSource(url: string): AddonsState {
    this.sources = this.sources.filter((source) => source.id !== url);
    this.saveSources();
    this.offered = this.offered.filter((offer) => offer.source !== url);
    this.changed();
    return this.state;
  }

  private saveSources(): void {
    writeFileSync(join(this.dir, SOURCES_FILE), JSON.stringify({ sources: this.sources.map((source) => source.id) }, null, 2), 'utf8');
  }

  // ───────────── installing ─────────────

  /** What a source offers under an id, read now: what an agent's request is answered from. */
  async offering(source: string, id: string): Promise<AddonOffer> {
    if (source !== OWN_SOURCE && !this.sources.some((s) => s.id === source)) throw new Error('That is not one of the sources of add-ons. A person adds a source in the window: Settings → Add-ons.');
    const entry = (await this.index(source)).addons.find((item) => item.id === id);
    if (!entry) throw new Error(`That source offers no add-on "${id}".`);
    return this.offer(source, entry);
  }

  /**
   * Fetches an add-on of a source, holds every file to its manifest, writes it into the data folder and loads it —
   * also over an older version of itself, which comes back if the new one cannot be loaded.
   */
  install(source: string, id: string): Promise<AddonSummary> {
    return this.jobs.run({ key: `addon.install:${id}`, label: `Installing the add-on ${id}`, mode: 'queue' }, async (job) => {
      await this.start();
      if (source !== OWN_SOURCE && !this.sources.some((s) => s.id === source)) throw new Error('That is not one of the sources of add-ons.');
      const entry = (await this.index(source)).addons.find((item) => item.id === id);
      if (!entry) throw new Error(`That source offers no add-on "${id}".`);
      job.progress(0.05, 'Reading its manifest');
      const text = await this.read(source, entry.manifest, MAX_INDEX_BYTES);
      let manifest: AddonManifest;
      try {
        manifest = addonManifest(JSON.parse(text.toString('utf8')));
      } catch (e) {
        throw new Error(e instanceof SyntaxError ? `The manifest of ${id} is not JSON.` : (e as Error).message);
      }
      if (manifest.id !== id) throw new Error(`The source lists "${id}" but its manifest says "${manifest.id}".`);
      if (manifest.host > ADDON_HOST) throw new Error(`${manifest.name} ${manifest.version} is written for a newer Robot Studio (host contract ${manifest.host}; this one offers ${ADDON_HOST}).`);
      const total = manifest.files.reduce((sum, file) => sum + file.bytes, 0);
      if (total > MAX_ADDON_BYTES) throw new Error(`${manifest.name} is larger than the ${MAX_ADDON_BYTES / 1024 / 1024} MB an add-on may be.`);
      const base = posix.dirname(entry.manifest);
      const files: { path: string; bytes: Buffer }[] = [];
      let got = 0;
      for (const file of manifest.files) {
        job.check();
        const bytes = await this.read(source, base === '.' ? file.path : `${base}/${file.path}`, MAX_FILE_BYTES);
        // What is installed is what the manifest describes, to the byte.
        if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`${file.path} of ${manifest.name} is not the file its manifest describes (size or SHA-256 differs). Nothing was installed.`);
        files.push({ path: file.path, bytes });
        got += bytes.length;
        job.progress(0.1 + (0.8 * got) / Math.max(1, total), `${file.path}`);
      }

      // Written beside, then put in place: a crash never leaves half an add-on, and a failed update leaves the old one.
      const dir = join(this.dir, id), fresh = `${dir}.new`, old = `${dir}.old`;
      rmSync(fresh, { recursive: true, force: true });
      rmSync(old, { recursive: true, force: true });
      for (const file of files) {
        const target = join(fresh, ...file.path.split('/'));
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file.bytes);
      }
      writeFileSync(join(fresh, 'addon.json'), JSON.stringify(manifest, null, 2), 'utf8');
      writeFileSync(join(fresh, FROM_FILE), JSON.stringify({ source, at: new Date().toISOString() }), 'utf8');
      const had = existsSync(dir);
      if (had) renameSync(dir, old);
      renameSync(fresh, dir);
      job.progress(0.95, 'Loading it');
      try {
        await this.load(id, true);
      } catch (e) {
        rmSync(dir, { recursive: true, force: true });
        this.broken.delete(id);
        if (had) {
          renameSync(old, dir);
          await this.load(id).catch(() => undefined);
        }
        this.changed();
        throw new Error(`${manifest.name} ${manifest.version} could not be loaded, and was not installed: ${(e as Error).message}`);
      }
      rmSync(old, { recursive: true, force: true });
      this.offered = this.offered.map((offer) => (offer.id === id ? { ...offer, state: compareVersions(offer.version, manifest.version) > 0 ? 'update' : 'installed' } : offer));
      this.changed();
      return this.state.installed.find((addon) => addon.id === id)!;
    });
  }

  /** Takes an installed add-on out: its drivers are gone at once, its files are deleted. A printer keeps the link it had. */
  remove(id: string): AddonsState {
    if (!this.loaded.has(id) && !this.broken.has(id)) throw new Error(`There is no installed add-on "${id}".`);
    this.loaded.delete(id);
    this.broken.delete(id);
    rmSync(join(this.dir, id), { recursive: true, force: true });
    this.offered = this.offered.map((offer) => (offer.id === id ? { ...offer, state: 'new' } : offer));
    this.changed();
    return this.state;
  }

  // ───────────── loading ─────────────

  /**
   * Loads an installed add-on: its files held to its manifest once more, its module imported, `activate` called
   * with the host. `strict` rethrows what goes wrong (an install); otherwise it is kept as the add-on's problem.
   */
  private async load(id: string, strict = false): Promise<void> {
    const dir = join(this.dir, id);
    let manifest: AddonManifest | undefined;
    let source = OWN_SOURCE;
    try {
      manifest = addonManifest(JSON.parse(readFileSync(join(dir, 'addon.json'), 'utf8')));
      if (manifest.id !== id) throw new Error(`its folder is "${id}" and its manifest says "${manifest.id}"`);
      try {
        source = String(JSON.parse(readFileSync(join(dir, FROM_FILE), 'utf8')).source ?? OWN_SOURCE);
      } catch {
        /* installed before it was written down where from */
      }
      if (manifest.host > ADDON_HOST) throw new Error(`it is written for a newer Robot Studio (host contract ${manifest.host})`);
      for (const file of manifest.files) {
        const bytes = readFileSync(join(dir, ...file.path.split('/')));
        if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`${file.path} is not as it was installed`);
      }
      const declared = new Set((manifest.provides.printerLinks ?? []).map((spec) => spec.kind));
      const links = new Map<string, PrinterLinkDriver>();
      const host: AddonHost = {
        version: ADDON_HOST,
        printerLink: (driver) => {
          if (!driver || typeof driver.kind !== 'string' || typeof driver.send !== 'function') throw new Error('printerLink takes a driver: its kind and its send');
          if (!declared.has(driver.kind)) throw new Error(`it gives a driver for "${driver.kind}", which its manifest does not declare`);
          links.set(driver.kind, driver);
        },
      };
      // A module is kept by its address: a number in it loads this version's code and not the one before.
      const module = await import(/* @vite-ignore */ `${pathToFileURL(join(dir, ...manifest.main.split('/'))).href}?load=${++this.loads}`);
      if (typeof module.activate !== 'function') throw new Error(`${manifest.main} exports no activate(host)`);
      await Promise.race([Promise.resolve(module.activate(host)), new Promise((_, reject) => setTimeout(() => reject(new Error('it did not finish starting within 10 seconds')), 10_000).unref?.())]);
      for (const kind of declared) if (!links.has(kind)) throw new Error(`its manifest declares the link "${kind}" and its code gives no driver for it`);
      this.broken.delete(id);
      this.loaded.set(id, { manifest, source, links });
    } catch (e) {
      this.loaded.delete(id);
      this.broken.set(id, { ...(manifest ? { manifest } : {}), source, problem: (e as Error).message });
      if (strict) throw e;
    }
  }
}
