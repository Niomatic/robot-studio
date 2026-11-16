import './builtin';
import { libraryPackages, onLibraries } from './packages';
import type { SchematicSymbolKind } from '../symbols';
import type { Vec2 } from '../types';
import type { SeriesName } from './values';

/**
 * The standard library of board components (brief 134) as data: library/electrical holds the
 * families — which kinds of resistor, capacitor and inductor there are, in which packages —
 * and the footprints converted from KiCad's libraries. Nothing here is a part yet: a part is
 * one choice of package, value and rating, made by core/library/standard.ts.
 */

export type FamilyId = 'resistor' | 'capacitor' | 'inductor';

/** The body of a package, in millimetres: what its 3D shape and its picture are drawn from. */
export type Body =
  | { shape: 'chip' | 'molded'; size: [number, number, number]; terminal: number }
  | { shape: 'block'; size: [number, number, number] }
  | { shape: 'can'; diameter: number; height: number; base: number }
  | { shape: 'radial' | 'bead' | 'drum'; diameter: number; height: number; pitch: number; lead: number }
  | { shape: 'axial'; length: number; diameter: number; pitch: number; lead: number }
  | { shape: 'disc'; diameter: number; thickness: number; pitch: number; lead: number };

export interface StdPackage {
  id: string;
  /** Short, as the sheet writes it under the symbol: "0603", "case B". */
  label: string;
  name: string;
  /** "Library:Name" in KiCad's footprint libraries, converted into library/electrical/footprints. */
  footprint: string;
  body: Body;
  /** What every general-purpose part of this size carries; absent where it depends on the part bought. */
  ratings?: { power_W?: number; max_working_V?: number };
  note?: string;
}

export interface StdTechnology {
  id: string;
  name: string;
  /** Short, for the catalogue's "kind" and the line under a symbol: "Tantalum capacitor". */
  subcategory: string;
  summary: string;
  mount: 'smd' | 'tht';
  polarized: boolean;
  /** How the body shows which terminal is which; only a polarised part. */
  polarity?: string;
  symbol: SchematicSymbolKind;
  picture: string;
  color: string;
  /** Per cent; the first is what a part gets when nothing is said. */
  tolerances: number[];
  /** Rated voltages a part is asked for in (capacitors). */
  voltages?: number[];
  /** A ceramic chip capacitor's dielectrics, each with what it comes in; the first is what a part gets when nothing is said. */
  dielectrics?: { id: string; name: string; tolerances: number[]; voltages: number[]; series: SeriesName[]; note: string }[];
  values: { min: number; max: number; zero?: boolean; series: SeriesName[] | Record<string, SeriesName[]> };
  /** Where the ratings of its packages were read. */
  ratings?: { title: string; url: string; note: string };
  /** The datasheets its sizes, voltages and polarity marks were read from. */
  sources?: { title: string; url: string }[];
  /** What of the drawn body is typical rather than exact. */
  bodyNote?: string;
  packages: StdPackage[];
}

export interface StdFamily {
  family: FamilyId;
  /** The letter of the family in a standard part's id: std.r.…, std.c.…, std.l.… */
  code: string;
  name: string;
  plural: string;
  refPrefix: string;
  /** The value a part of the family has: its unit, and the key and scale it is listed under in a part's specs. */
  quantity: { name: string; unit: string; key: string; scale: number };
  technologies: StdTechnology[];
}

export interface LibraryPad { number: string; at: Vec2; size: Vec2; drill: number; shape: 'circle' | 'rect' | 'oval'; corner?: number }
export interface LibraryFootprint {
  description: string;
  mount: 'smd' | 'tht';
  /** Our origin — the middle of the two pads — in KiCad's own frame. */
  origin: Vec2;
  /** Extent of the fabrication outline: x0, y0, x1, y1. */
  body: [number, number, number, number];
  pads: LibraryPad[];
  courtyard: Vec2[];
  silk: Vec2[][];
  /** The 3D model KiCad ships for it, under its 3D model folder. */
  model?: string;
  sha256: string;
}
export interface FootprintLibrary { library: string; source: { url: string; author: string; license: string; licenseUrl: string; formatVersion: string }; footprints: Record<string, LibraryFootprint> }

/**
 * The families of every library package in effect, as one: a package adds kinds (technologies)
 * to a family, and packages to a kind — what is already there under the same id stays.
 * The array is the same object for good; its content follows the packages.
 */
export const FAMILIES: StdFamily[] = [];

const LIBRARIES = new Map<string, FootprintLibrary>();

onLibraries(() => {
  FAMILIES.length = 0;
  LIBRARIES.clear();
  for (const pkg of libraryPackages()) {
    for (const lib of pkg.electrical?.footprints ?? []) {
      const have = LIBRARIES.get(lib.library);
      LIBRARIES.set(lib.library, have ? { ...have, footprints: { ...lib.footprints, ...have.footprints } } : lib);
    }
    for (const family of pkg.electrical?.families ?? []) {
      const have = FAMILIES.find((item) => item.family === family.family);
      if (!have) {
        FAMILIES.push({ ...family, technologies: family.technologies.map((technology) => ({ ...technology, packages: [...technology.packages] })) });
        continue;
      }
      for (const technology of family.technologies) {
        // A package id is unique in its family: one that is taken, in any kind, is not added again.
        const fresh = technology.packages.filter((item) => !have.technologies.some((kind) => kind.packages.some((taken) => taken.id === item.id)));
        const kind = have.technologies.find((item) => item.id === technology.id);
        if (kind) kind.packages.push(...fresh);
        else if (fresh.length) have.technologies.push({ ...technology, packages: fresh });
      }
    }
  }
});

/** A converted footprint and where it came from, by "Library:Name". */
export function libraryFootprint(ref: string): { name: string; footprint: LibraryFootprint; source: FootprintLibrary['source'] & { library: string } } {
  const [library, name] = ref.split(':');
  const lib = LIBRARIES.get(library), footprint = lib?.footprints[name];
  if (!lib || !footprint) throw new Error(`The standard library has no footprint ${ref}. Run scripts/library/import-kicad-footprints.mjs.`);
  return { name, footprint, source: { ...lib.source, library } };
}

export const familyOf = (id: string): StdFamily | undefined => FAMILIES.find((family) => family.family === id || family.code === id);

/** The technology a package of a family belongs to: package ids are unique within their family. */
export function packageOf(family: StdFamily, packageId: string): { technology: StdTechnology; pkg: StdPackage } | undefined {
  for (const technology of family.technologies) {
    const pkg = technology.packages.find((item) => item.id === packageId);
    if (pkg) return { technology, pkg };
  }
  return undefined;
}
