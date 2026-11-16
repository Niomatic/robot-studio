import type { ModuleDef } from '../types';
import { bearingFile } from './bearingData';
import { fastenerFile } from './fastenerData';
import type { FamilyId, FootprintLibrary, LibraryFootprint, StdFamily, StdTechnology } from './electrical';
import type { LibraryPackage, PackageManifest } from './packages';

/**
 * A library package put together from its manifest and its files (brief 148) — the same way
 * for the packages that ship with the app and for one that was fetched from an address. What
 * a file holds is checked for its form here; that every part it makes is a sound module is
 * checked with the package in effect (core/library/check.ts).
 */

/** The families a package may add kinds and packages to: the ones this app draws a symbol and a picture for. */
export const FAMILY_IDS: readonly FamilyId[] = ['resistor', 'capacitor', 'inductor'];

const isObject = (raw: unknown): raw is Record<string, any> => !!raw && typeof raw === 'object' && !Array.isArray(raw);
const isText = (raw: unknown, max = 600): raw is string => typeof raw === 'string' && raw.length > 0 && raw.length <= max;
const isNumbers = (raw: unknown, count?: number): raw is number[] => Array.isArray(raw) && (count === undefined || raw.length === count) && raw.every((value) => typeof value === 'number' && Number.isFinite(value));

function technology(raw: any, family: string): StdTechnology {
  const where = `${family}, kind "${raw?.id}"`;
  if (!isObject(raw) || !/^[a-z0-9][a-z0-9-]{0,23}$/.test(String(raw.id))) throw new Error(`${family}: a kind needs an id of lowercase letters and digits.`);
  for (const key of ['name', 'subcategory', 'summary', 'symbol', 'picture', 'color']) if (!isText(raw[key])) throw new Error(`${where}: "${key}" is required.`);
  if (raw.mount !== 'smd' && raw.mount !== 'tht') throw new Error(`${where}: mount is "smd" or "tht".`);
  if (typeof raw.polarized !== 'boolean') throw new Error(`${where}: polarized is true or false.`);
  if (!isNumbers(raw.tolerances) || !raw.tolerances.length) throw new Error(`${where}: tolerances lists at least one, in per cent.`);
  if (!isObject(raw.values) || !(raw.values.min > 0) || !(raw.values.max >= raw.values.min) || !raw.values.series) throw new Error(`${where}: values needs min, max and series.`);
  if (!Array.isArray(raw.packages) || !raw.packages.length || raw.packages.length > 200) throw new Error(`${where}: 1 to 200 packages.`);
  for (const pkg of raw.packages) {
    if (!isObject(pkg) || !/^[a-z0-9][a-z0-9.x-]{0,31}$/.test(String(pkg.id))) throw new Error(`${where}: a package needs an id of lowercase letters, digits, "." and "-"; "${pkg?.id}" is not one.`);
    if (!isText(pkg.label, 40) || !isText(pkg.name, 120)) throw new Error(`${where}, package ${pkg.id}: label and name are required.`);
    if (!/^[A-Za-z0-9_]+:[A-Za-z0-9_.+-]+$/.test(String(pkg.footprint))) throw new Error(`${where}, package ${pkg.id}: footprint is "Library:Name".`);
    if (!isObject(pkg.body) || !isText(pkg.body.shape, 20)) throw new Error(`${where}, package ${pkg.id}: body needs a shape and its dimensions.`);
  }
  return raw as StdTechnology;
}

/** One family file. A family this app does not draw is refused: its kinds could not be shown. */
export function electricalFamily(raw: any): StdFamily {
  if (!isObject(raw) || !FAMILY_IDS.includes(raw.family)) throw new Error(`A file of board components is for one of the families ${FAMILY_IDS.join(', ')}; "${raw?.family}" is not one this Robot Studio draws.`);
  for (const key of ['code', 'name', 'plural', 'refPrefix']) if (!isText(raw[key], 40)) throw new Error(`${raw.family}: "${key}" is required.`);
  if (!isObject(raw.quantity) || !isText(raw.quantity.unit, 8) || !isText(raw.quantity.key, 40) || !(raw.quantity.scale > 0)) throw new Error(`${raw.family}: quantity needs unit, key and scale.`);
  if (!Array.isArray(raw.technologies) || !raw.technologies.length || raw.technologies.length > 60) throw new Error(`${raw.family}: 1 to 60 kinds (technologies).`);
  return { ...raw, technologies: raw.technologies.map((item: unknown) => technology(item, raw.family)) } as StdFamily;
}

function footprint(raw: any, name: string): LibraryFootprint {
  if (!isObject(raw) || (raw.mount !== 'smd' && raw.mount !== 'tht')) throw new Error(`footprint ${name}: mount is "smd" or "tht".`);
  if (!isNumbers(raw.origin, 2) || !isNumbers(raw.body, 4)) throw new Error(`footprint ${name}: origin is two numbers, body four.`);
  if (!Array.isArray(raw.pads) || raw.pads.length < 2 || raw.pads.length > 400) throw new Error(`footprint ${name}: 2 to 400 pads.`);
  for (const pad of raw.pads) {
    if (!isObject(pad) || !isText(pad.number, 8) || !isNumbers(pad.at, 2) || !isNumbers(pad.size, 2) || !(pad.drill >= 0) || !['circle', 'rect', 'oval'].includes(pad.shape)) throw new Error(`footprint ${name}: a pad needs number, at, size, drill and shape.`);
  }
  if (!Array.isArray(raw.courtyard) || !raw.courtyard.every((point: unknown) => isNumbers(point, 2))) throw new Error(`footprint ${name}: courtyard is a list of points.`);
  if (!Array.isArray(raw.silk) || !raw.silk.every((line: unknown) => Array.isArray(line) && line.every((point) => isNumbers(point, 2)))) throw new Error(`footprint ${name}: silk is a list of lines.`);
  return raw as LibraryFootprint;
}

/** One file of land patterns: a footprint library by name, with where it came from. */
export function footprintLibrary(raw: any): FootprintLibrary {
  if (!isObject(raw) || !/^[A-Za-z0-9_]{1,60}$/.test(String(raw.library))) throw new Error('A file of footprints needs "library": its name, as letters, digits and "_".');
  if (!isObject(raw.source) || !['url', 'author', 'license', 'formatVersion'].every((key) => isText(raw.source[key], 300))) throw new Error(`${raw.library}: source needs url, author, license and formatVersion.`);
  if (!isObject(raw.footprints) || Object.keys(raw.footprints).length > 2000) throw new Error(`${raw.library}: footprints is an object of up to 2000, by name.`);
  for (const [name, item] of Object.entries(raw.footprints)) {
    if (!/^[A-Za-z0-9_.+-]{1,100}$/.test(name)) throw new Error(`${raw.library}: "${name}" is not a footprint name.`);
    footprint(item, name);
  }
  return raw as FootprintLibrary;
}

/** Parts listed one by one: `{ "modules": [ … ] }`, each a module definition (checked as one in core/library/check.ts). */
function modulesFile(raw: any): ModuleDef[] {
  const list = Array.isArray(raw) ? raw : raw?.modules;
  if (!Array.isArray(list) || list.length > 5000 || !list.every(isObject)) throw new Error('A file of parts is { "modules": [ … ] }, up to 5000 of them.');
  return list as ModuleDef[];
}

/** The package a manifest describes, with what each of its files holds. `read` gives a file's parsed JSON by its path. */
export function assemblePackage(manifest: PackageManifest, read: (path: string) => unknown): LibraryPackage {
  const { format: _format, formatVersion: _version, files, ...info } = manifest;
  const pkg: LibraryPackage = { ...info };
  for (const file of files) {
    try {
      const raw = read(file.path);
      if (file.holds === 'bearings') (pkg.bearings ??= []).push(...bearingFile(raw));
      else if (file.holds === 'fasteners') {
        const { threads, families } = fastenerFile(raw), own = (pkg.fasteners ??= { threads: {}, families: [] });
        own.families.push(...families);
        // What a file says of a thread holds for the files after it.
        own.threads = { ...threads, ...own.threads };
      }
      else if (file.holds === 'electrical-family') (pkg.electrical ??= { families: [], footprints: [] }).families.push(electricalFamily(raw));
      else if (file.holds === 'footprints') (pkg.electrical ??= { families: [], footprints: [] }).footprints.push(footprintLibrary(raw));
      else (pkg.modules ??= []).push(...modulesFile(raw));
    } catch (e) {
      throw new Error(`Library ${manifest.id}, ${file.path}: ${(e as Error).message}`);
    }
  }
  return pkg;
}

/** What a package holds, in a few words: "1,240 bearings", "1,600 fasteners", "61 packages of board components", "12 parts". */
export function packageHolds(pkg: LibraryPackage, bearings: number, fasteners = 0): string {
  const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
  const packages = pkg.electrical?.families.reduce((sum, family) => sum + family.technologies.reduce((n, item) => n + item.packages.length, 0), 0) ?? 0;
  return [bearings ? count(bearings, 'bearing', 'bearings') : '', fasteners ? count(fasteners, 'fastener', 'fasteners') : '', packages ? `${count(packages, 'package', 'packages')} of board components` : '', pkg.modules?.length ? count(pkg.modules.length, 'part', 'parts') : ''].filter(Boolean).join(' · ') || 'Nothing this version can use';
}
