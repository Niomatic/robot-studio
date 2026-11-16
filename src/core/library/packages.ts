import type { ModuleDef } from '../types';
import type { BearingSeries } from './bearingData';
import type { FastenerFile } from './fastenerData';
import type { FootprintLibrary, StdFamily } from './electrical';

/**
 * Library packages (brief 148): the standard libraries are packages — the ones that ship with
 * the app, and the ones a person adds from an address. A package is a folder with a manifest
 * (`library.json`) that names its files; an index (`index.json`) lists the packages a source
 * offers. This file is the format and the set of packages in effect; reading a source is the
 * server's job (src/server/library).
 */

export const PACKAGE_FORMAT = 'robot-studio-library';
export const INDEX_FORMAT = 'robot-studio-library-index';
export const FORMAT_VERSION = 1;
export const MANIFEST_FILE = 'library.json';

/** What a file of a package holds. A new kind of content is a new word here, and its reader in core/library/assemble.ts. */
export const HOLDS = ['bearings', 'fasteners', 'electrical-family', 'footprints', 'modules'] as const;
export type Holds = (typeof HOLDS)[number];

export type LibraryKind = 'mechanical' | 'electrical';

export interface PackageInfo {
  /** "robotstudio.bearings": lowercase letters, digits, ".", "-" or "_". */
  id: string;
  name: string;
  /** Three numbers, "1.0.0": a source offers an update when its version is higher. */
  version: string;
  kind: LibraryKind;
  description: string;
  license?: string;
  homepage?: string;
}

/** `library.json`: what a package is, and the files it is made of — paths beside the manifest. */
export interface PackageManifest extends PackageInfo {
  format: typeof PACKAGE_FORMAT;
  formatVersion: number;
  files: { path: string; holds: Holds }[];
}

/** `index.json`: the packages a source offers, each with the path of its manifest beside the index. */
export interface LibraryIndex {
  format: typeof INDEX_FORMAT;
  formatVersion: number;
  name: string;
  packages: (PackageInfo & { manifest: string })[];
}

/** A package as the app uses it: its manifest's facts and everything its files hold. */
export interface LibraryPackage extends PackageInfo {
  /** Ships with the app; cannot be removed. */
  builtin?: boolean;
  /** The index it was added from. */
  source?: string;
  bearings?: BearingSeries[];
  /** Families of fasteners, with what their thread sizes need to be known by. */
  fasteners?: FastenerFile;
  electrical?: { families: StdFamily[]; footprints: FootprintLibrary[] };
  /** Parts listed one by one, as module definitions. */
  modules?: ModuleDef[];
}

const text = (raw: unknown, what: string, max: number, required = true): string => {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value && required) throw new Error(`A library needs its ${what}.`);
  if (value.length > max) throw new Error(`A library's ${what} is limited to ${max} characters.`);
  return value;
};

/** A path inside a package or a source: forward slashes, no way out of its folder, no address of its own. */
export function safePath(raw: unknown): string {
  const path = typeof raw === 'string' ? raw : '';
  if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(path) || path.split('/').some((part) => part === '.' || part === '..') || path.length > 200) throw new Error(`"${path}" is not a path inside the library: use letters, digits, ".", "-", "_" and "/" — no "..", no address.`);
  return path;
}

/** The facts every package states, checked. Throws with what is wrong. */
export function packageInfo(raw: any): PackageInfo {
  if (!raw || typeof raw !== 'object') throw new Error('A library is described by an object.');
  const id = String(raw.id ?? '');
  if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id)) throw new Error(`Library id "${id}" is invalid: use 2–64 lowercase letters, digits, ".", "_" or "-".`);
  const version = String(raw.version ?? '');
  if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) throw new Error(`Library ${id} needs a version of three numbers, such as 1.0.0.`);
  if (raw.kind !== 'mechanical' && raw.kind !== 'electrical') throw new Error(`Library ${id} has to say its kind: "mechanical" or "electrical".`);
  const license = text(raw.license, 'licence', 200, false), homepage = text(raw.homepage, 'homepage', 300, false);
  return { id, name: text(raw.name, 'name', 80), version, kind: raw.kind, description: text(raw.description, 'description', 600, false), ...(license ? { license } : {}), ...(/^https:\/\//.test(homepage) ? { homepage } : {}) };
}

export function packageManifest(raw: any): PackageManifest {
  if (raw?.format !== PACKAGE_FORMAT) throw new Error(`This is not a Robot Studio library: its "format" is not "${PACKAGE_FORMAT}".`);
  if (raw.formatVersion !== FORMAT_VERSION) throw new Error(`This library is written in format ${raw.formatVersion}; this Robot Studio reads format ${FORMAT_VERSION}.`);
  const info = packageInfo(raw);
  if (!Array.isArray(raw.files) || !raw.files.length || raw.files.length > 200) throw new Error(`Library ${info.id} has to list 1 to 200 files.`);
  const files = raw.files.map((file: any) => {
    if (!HOLDS.includes(file?.holds)) throw new Error(`Library ${info.id}: a file holds "${file?.holds}", which this Robot Studio does not know. It knows: ${HOLDS.join(', ')}.`);
    return { path: safePath(file.path), holds: file.holds as Holds };
  });
  return { format: PACKAGE_FORMAT, formatVersion: FORMAT_VERSION, ...info, files };
}

export function libraryIndex(raw: any): LibraryIndex {
  if (raw?.format !== INDEX_FORMAT) throw new Error(`This is not an index of Robot Studio libraries: its "format" is not "${INDEX_FORMAT}".`);
  if (raw.formatVersion !== FORMAT_VERSION) throw new Error(`This index is written in format ${raw.formatVersion}; this Robot Studio reads format ${FORMAT_VERSION}.`);
  if (!Array.isArray(raw.packages) || raw.packages.length > 500) throw new Error('An index lists up to 500 libraries.');
  const packages = raw.packages.map((item: any) => ({ ...packageInfo(item), manifest: safePath(item?.manifest) }));
  return { format: INDEX_FORMAT, formatVersion: FORMAT_VERSION, name: text(raw.name, 'name', 80), packages };
}

/** 1 when version a is newer than b, -1 when older, 0 when the same. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) ? 1 : -1;
  return 0;
}

// ───────────────────────────── the packages in effect ─────────────────────────────

let builtin: LibraryPackage[] = [];
let added: LibraryPackage[] = [];
let revision = 0;
const listeners: (() => void)[] = [];

/** Every package in effect: the app's own first, then the ones that were added. */
export const libraryPackages = (): LibraryPackage[] => [...builtin, ...added];

/** Counts up whenever the set of packages changes: what was worked out from it is stale. */
export const libraryRevision = (): number => revision;

/** Runs now and again after every change of the packages: for what is derived from them. */
export function onLibraries(listener: () => void): void {
  listeners.push(listener);
  listener();
}

function changed(): void {
  revision++;
  for (const listener of listeners) listener();
}

/** The packages that ship with the app (core/library/builtin.ts says them once, at load). */
export function setBuiltinLibraries(packages: LibraryPackage[]): void {
  builtin = packages.map((pkg) => ({ ...pkg, builtin: true }));
  changed();
}

/** The packages a person added, already checked (the server reads them; a window is told them). A package under the id of one of the app's own is left out. */
export function setAddedLibraries(packages: LibraryPackage[]): void {
  const own = new Set(builtin.map((pkg) => pkg.id));
  added = packages.filter((pkg) => !own.has(pkg.id));
  changed();
}
