import { normalizeLinkSpec, type PrinterLinkSpec } from './printerLink';

/**
 * Add-ons (brief 200): what the studio does for one maker's machines, or with code too heavy or too particular to
 * be everybody's, is not part of the app. It is an add-on — a folder with a manifest and code — installed on this
 * computer when the person needs it, from the add-ons that came beside the app or from an address where add-ons
 * are published. The standard is addons/README.md; this file is its pure half: the manifest, the index of a
 * source, and what the window and agents are told. Loading and running an add-on is the server's
 * (src/server/addons).
 *
 * An add-on says in its manifest, as data, what it brings (`provides`): the window draws that and the core checks
 * by it, so no code of an add-on runs in a window. Its code runs in the server and reaches the studio only through
 * the host contract (ADDON_HOST).
 */

export const ADDON_FORMAT = 'robot-studio-addon';
export const ADDON_INDEX_FORMAT = 'robot-studio-addons';
export const ADDON_FORMAT_VERSION = 1;
/** The version of the host contract this app offers an add-on's code. */
export const ADDON_HOST = 1;

/** What an add-on brings, declared. A new kind of thing an add-on may bring is a new key here and in the host contract. */
export interface AddonProvides {
  /** Ways a sliced file reaches a printer. */
  printerLinks?: PrinterLinkSpec[];
}

export interface AddonFile {
  path: string;
  bytes: number;
  sha256: string;
}

export interface AddonManifest {
  format: typeof ADDON_FORMAT;
  formatVersion: number;
  id: string;
  name: string;
  version: string;
  description: string;
  publisher?: string;
  license?: string;
  /** The host contract its code is written for. */
  host: number;
  /** The file of the add-on that is loaded: an ES module that exports activate(host). */
  main: string;
  /** Every file of the add-on, each with its size and SHA-256: what is installed is what the manifest describes. */
  files: AddonFile[];
  provides: AddonProvides;
}

/** A path inside an add-on or a source: forward slashes, plain names, never out of its folder. */
export const addonPath = (path: unknown): path is string => typeof path === 'string' && path.length <= 200 && /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(path) && !path.split('/').some((part) => /^\.+$/.test(part));

const words = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f]/.test(value) ? value.trim() : undefined);

function provides(raw: any, id: string): AddonProvides {
  const out: AddonProvides = {};
  const stray = Object.keys(raw ?? {}).filter((key) => key !== 'printerLinks');
  if (stray.length) throw new Error(`Add-on ${id} provides "${stray[0]}", which this Robot Studio does not know: it is for a newer one.`);
  if (raw?.printerLinks !== undefined) {
    if (!Array.isArray(raw.printerLinks) || raw.printerLinks.length > 8) throw new Error(`Add-on ${id}: printerLinks is a list of at most eight kinds of link.`);
    out.printerLinks = raw.printerLinks.map(normalizeLinkSpec);
    if (new Set(out.printerLinks!.map((spec) => spec.kind)).size !== out.printerLinks!.length) throw new Error(`Add-on ${id} names a kind of link twice.`);
  }
  return out;
}

/** A manifest from untrusted input: a file beside the app, an address, the data folder. */
export function addonManifest(raw: any): AddonManifest {
  if (raw?.format !== ADDON_FORMAT) throw new Error('That is not the manifest of a Robot Studio add-on.');
  if (raw.formatVersion !== ADDON_FORMAT_VERSION) throw new Error(`This add-on is written in format ${raw.formatVersion}; this Robot Studio reads format ${ADDON_FORMAT_VERSION}.`);
  const id = String(raw.id ?? '');
  if (!/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(id) || id.length > 60) throw new Error('An add-on\'s id is its publisher and its name in lowercase: "robotstudio.bambu-lab".');
  const name = words(raw.name, 60), description = words(raw.description, 600);
  if (!name || !description) throw new Error(`Add-on ${id} needs a name and a description.`);
  if (!/^\d+\.\d+\.\d+$/.test(String(raw.version ?? ''))) throw new Error(`Add-on ${id}: its version is three numbers, "1.0.0".`);
  if (!Number.isInteger(raw.host) || raw.host < 1) throw new Error(`Add-on ${id} says which host contract it is written for: "host": ${ADDON_HOST}.`);
  if (!Array.isArray(raw.files) || !raw.files.length || raw.files.length > 200) throw new Error(`Add-on ${id} lists its files: between 1 and 200.`);
  const files = raw.files.map((file: any): AddonFile => {
    if (!addonPath(file?.path) || file.path === 'addon.json') throw new Error(`Add-on ${id}: "${String(file?.path)}" is not the path of a file inside it.`);
    if (!Number.isInteger(file.bytes) || file.bytes < 0 || !/^[0-9a-f]{64}$/.test(String(file.sha256 ?? ''))) throw new Error(`Add-on ${id}: ${file.path} needs its size in bytes and its SHA-256.`);
    return { path: file.path, bytes: file.bytes, sha256: file.sha256 };
  });
  if (new Set(files.map((file: AddonFile) => file.path.toLowerCase())).size !== files.length) throw new Error(`Add-on ${id} lists a file twice.`);
  if (!files.some((file: AddonFile) => file.path === raw.main) || !/\.mjs$/.test(String(raw.main))) throw new Error(`Add-on ${id}: "main" is the ES module (.mjs) among its files that is loaded.`);
  const publisher = words(raw.publisher, 60), license = words(raw.license, 200);
  return { format: ADDON_FORMAT, formatVersion: ADDON_FORMAT_VERSION, id, name, version: raw.version, description, ...(publisher ? { publisher } : {}), ...(license ? { license } : {}), host: raw.host, main: raw.main, files, provides: provides(raw.provides, id) };
}

/** What an add-on brings, in a few words each: what a list of add-ons says of one. */
export const providesText = (given: AddonProvides): string[] => (given.printerLinks ?? []).map((spec) => `Printer link: ${spec.label}`);

/** An add-on as a source lists it: enough to offer it without fetching it. */
export interface AddonIndexEntry {
  id: string;
  name: string;
  version: string;
  description: string;
  /** Where its manifest is, from the index. */
  manifest: string;
  /** All its files together. */
  bytes: number;
  /** What it brings, short: for each kind of link, its kind, its label and whether it finds its printers. */
  provides: { printerLinks?: { kind: string; label: string; finds?: boolean }[] };
}

export interface AddonIndex {
  name: string;
  addons: AddonIndexEntry[];
}

/** The index of a source of add-ons, from untrusted input. An entry that is not well-formed is left out. */
export function addonIndex(raw: any): AddonIndex {
  if (raw?.format !== ADDON_INDEX_FORMAT || raw.formatVersion !== ADDON_FORMAT_VERSION || !Array.isArray(raw.addons)) throw new Error('That is not an index of Robot Studio add-ons.');
  const addons = raw.addons.slice(0, 200).flatMap((entry: any): AddonIndexEntry[] => {
    const id = String(entry?.id ?? ''), name = words(entry?.name, 60), description = words(entry?.description, 600);
    if (!/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(id) || !name || !description || !/^\d+\.\d+\.\d+$/.test(String(entry.version ?? '')) || !addonPath(entry.manifest)) return [];
    const links = (Array.isArray(entry.provides?.printerLinks) ? entry.provides.printerLinks : []).flatMap((link: any) => (words(link?.kind, 24) && words(link?.label, 40) ? [{ kind: link.kind, label: link.label, ...(link.finds ? { finds: true } : {}) }] : []));
    return [{ id, name, version: entry.version, description, manifest: entry.manifest, bytes: Number.isInteger(entry.bytes) && entry.bytes >= 0 ? entry.bytes : 0, provides: links.length ? { printerLinks: links } : {} }];
  });
  return { name: words(raw.name, 80) ?? 'Add-ons', addons };
}

// ───────────── what the window and agents are told ─────────────

/** Where add-ons are offered from: the folder that came beside the app ("own"), or an address the person added. */
export const OWN_SOURCE = 'own';

/** An add-on that is installed on this computer. */
export interface AddonSummary {
  id: string;
  name: string;
  version: string;
  description: string;
  publisher?: string;
  license?: string;
  /** Where it was installed from: OWN_SOURCE or the address of a source. */
  source: string;
  bytes: number;
  provides: AddonProvides;
  /** Its code is running. One that could not be loaded says why. */
  loaded: boolean;
  problem?: string;
}

/** An add-on a source offers. */
export interface AddonOffer extends Omit<AddonIndexEntry, 'manifest'> {
  source: string;
  state: 'new' | 'installed' | 'update';
}

export interface AddonSource {
  /** OWN_SOURCE, or the address of its index. */
  id: string;
  name?: string;
  error?: string;
}

export interface AddonsState {
  installed: AddonSummary[];
  offers: AddonOffer[];
  sources: AddonSource[];
}

export const NO_ADDONS: AddonsState = { installed: [], offers: [], sources: [] };

/** The kinds of link the running add-ons bring: what is put in effect on the server and in every window. */
export const addonLinks = (state: AddonsState): PrinterLinkSpec[] => state.installed.flatMap((addon) => (addon.loaded ? (addon.provides.printerLinks ?? []) : []));

/** The add-on that would bring a kind of link, when one is offered and not installed. */
export const offerOfLink = (state: AddonsState, kind: string): AddonOffer | undefined => state.offers.find((offer) => offer.state === 'new' && offer.provides.printerLinks?.some((link) => link.kind === kind));
