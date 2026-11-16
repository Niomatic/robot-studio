import { searchModules } from '../catalog';
import type { ModuleDef } from '../types';
import { bearingParts } from './bearings';
import { FAMILIES, type StdFamily, type StdPackage, type StdTechnology } from './electrical';
import { keyDiameter, THREADED } from './fastenerData';
import { fastenerParts } from './fasteners';
import { namedParts } from './index';
import { libraryPackages, libraryRevision, type LibraryPackage, type PackageInfo } from './packages';
import { parseStandardId, standardModule, standardPart } from './standard';

/**
 * A library looked into (brief 149): the groups it is made of — a family of fasteners, a kind
 * of bearing, a kind of board component — and the parts of each, as a list that can be paged
 * and searched. The window's Add dialog and the agents' tools read a library through this,
 * so both see the same thing.
 */

export interface LibraryGroup {
  /** Unique in its library: "iso4762", "deep-groove-ball", "resistor.chip", "parts". */
  id: string;
  name: string;
  standard?: string;
  /** What it is and where it is used. */
  about: string;
  parts: number;
  /** What its sizes run over: "M1.6 … M24", "bore 3 … 200 mm", "0402 … 2512". */
  sizes?: string;
  /** Where its table was read. */
  readFrom?: string;
  /** What a reader has to know about its list. */
  note?: string;
}

export interface LibraryOutline extends PackageInfo {
  builtin: boolean;
  /** The index it was added from. */
  source?: string;
  parts: number;
  groups: LibraryGroup[];
}

interface Opened {
  outline: LibraryOutline;
  /** The parts of each group, in the order of their tables. */
  byGroup: Map<string, ModuleDef[]>;
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const span = (values: number[], unit = '') => (values.length ? `${Math.min(...values)} … ${Math.max(...values)}${unit}` : undefined);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The part a package of board components is shown as: a value everybody has of it — a power of
 * ten of its range — at its first rating. A board component is made from a choice, so a list
 * can only show one of each package.
 */
export function typicalComponent(family: StdFamily, technology: StdTechnology, pkg: StdPackage): ModuleDef | undefined {
  const dielectric = technology.dielectrics?.[0];
  const voltage = (dielectric?.voltages ?? technology.voltages)?.[0];
  // A value in the middle of the range is the one a reader knows: 10 kΩ rather than 1 Ω.
  const exponents: number[] = [];
  for (let exponent = Math.ceil(Math.log10(technology.values.min) - 1e-9); 10 ** exponent <= technology.values.max * (1 + 1e-9); exponent++) exponents.push(exponent);
  const middle = exponents[Math.floor((exponents.length - 1) / 2)];
  for (const exponent of [...exponents].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))) {
    try {
      const def = standardModule(standardPart({ family: family.family, package: pkg.id, value: 10 ** exponent, ...(voltage !== undefined ? { voltage } : {}), ...(dielectric ? { dielectric: dielectric.id } : {}) }).id);
      if (def) return def;
    } catch {
      /* not a value this package is made in: the next one */
    }
  }
  return undefined;
}

function open(pkg: LibraryPackage): Opened {
  const groups: LibraryGroup[] = [], byGroup = new Map<string, ModuleDef[]>();
  const add = (group: Omit<LibraryGroup, 'parts'>, parts: ModuleDef[]) => {
    if (!parts.length) return;
    groups.push({ ...group, parts: parts.length });
    byGroup.set(group.id, parts);
  };

  // Bearings: a group for each kind, with the series it holds.
  const kinds = new Map<string, ReturnType<typeof bearingParts>>();
  for (const part of bearingParts()) {
    if (!pkg.bearings?.includes(part.series)) continue;
    const list = kinds.get(part.series.subcategory);
    if (list) list.push(part);
    else kinds.set(part.series.subcategory, [part]);
  }
  for (const [name, parts] of kinds) {
    const series = [...new Set(parts.map((part) => part.series))];
    add(
      {
        id: slug(name),
        name: `${name} bearings`,
        standard: [...new Set(series.map((item) => item.standard?.split(',')[0]).filter(Boolean))].join(' · ') || undefined,
        // What its series say alike; where each says something of its own, that is on the part.
        about: series.every((item) => item.summary === series[0].summary) ? series[0].summary : `${series.length} series of ${name.toLowerCase()} bearings: each part says what its series is for.`,
        sizes: `bore ${span(parts.map((part) => part.d), ' mm')}`,
        readFrom: [...new Set(series.map((item) => item.source.title))].join('; '),
        note: `Series ${series.map((item) => item.designs?.map((design) => design.prefix).join(' / ') ?? item.id.toUpperCase()).join(', ')}.`,
      },
      parts.map((part) => part.def),
    );
  }

  // Fasteners: a group for each family of a standard.
  for (const family of pkg.fasteners?.families ?? []) {
    const parts = fastenerParts().filter((part) => part.family === family);
    const keys = Object.keys(family.rows);
    add(
      {
        id: family.id,
        name: capital(family.noun),
        standard: [family.standard, ...(family.also ?? [])].join(' · '),
        about: family.summary,
        sizes: THREADED.includes(family.type) ? `${keys[0]} … ${keys[keys.length - 1]}` : `Ø${span(keys.map(keyDiameter), ' mm')}`,
        readFrom: family.source.title,
      },
      parts.map((part) => part.def),
    );
  }

  // Board components: a group for each kind, a row for each package it is made in.
  for (const family of pkg.electrical?.families ?? []) {
    const live = FAMILIES.find((item) => item.family === family.family);
    for (const technology of family.technologies) {
      // A package whose id was taken by a library that came first is not this library's.
      const packages = technology.packages.filter((item) => live?.technologies.some((kind) => kind.packages.includes(item)));
      const parts = packages.flatMap((item) => typicalComponent(live!, technology, item) ?? []);
      add(
        {
          id: `${family.family}.${technology.id}`,
          name: capital(technology.name),
          about: technology.summary,
          sizes: packages.length ? `${packages[0].label} … ${packages[packages.length - 1].label}` : undefined,
          readFrom: technology.ratings?.title ?? technology.sources?.[0]?.title,
          note: 'One row for each package, shown with a typical value: any standard value of its range is made — with standard_component, or in Schematic → Add → Board component.',
        },
        parts,
      );
    }
  }

  if (pkg.modules?.length) add({ id: 'parts', name: 'Parts', about: 'Parts this library lists one by one.' }, pkg.modules);

  const { bearings: _bearings, fasteners: _fasteners, electrical: _electrical, modules: _modules, builtin, source, ...info } = pkg;
  return { outline: { ...info, builtin: builtin === true, ...(source ? { source } : {}), parts: groups.reduce((sum, group) => sum + group.parts, 0), groups }, byGroup };
}

let opened: { revision: number; libraries: Map<string, Opened> } | null = null;

function all(): Map<string, Opened> {
  if (opened?.revision !== libraryRevision()) opened = { revision: libraryRevision(), libraries: new Map(libraryPackages().map((pkg) => [pkg.id, open(pkg)])) };
  return opened.libraries;
}

/** Every library in effect with its groups: the app's own first, then the ones that were added. */
export const libraryOutlines = (): LibraryOutline[] => [...all().values()].map((item) => item.outline);

/** One library by its id ("robotstudio.fasteners"). */
export const libraryOutline = (id: string): LibraryOutline | undefined => all().get(id)?.outline;

export interface LibraryPartsQuery {
  /** Only the parts of this group. */
  group?: string;
  /** Words to match, a designation, or a standard and a size — as the catalogue is searched. */
  query?: string;
  offset?: number;
  limit?: number;
}

/**
 * The parts of a library as a list: all of them, those of one group, or those a search finds —
 * the part a query names first. `total` is how many there are; `parts` the page that was asked for.
 */
export function libraryParts(id: string, q: LibraryPartsQuery = {}): { total: number; parts: ModuleDef[] } | undefined {
  const library = all().get(id);
  if (!library) return undefined;
  let parts = q.group ? (library.byGroup.get(q.group) ?? []) : [...library.byGroup.values()].flat();
  const query = (q.query ?? '').trim();
  if (query) {
    const own = new Set(parts);
    parts = [...new Set([...namedParts({ query }).filter((def) => own.has(def)), ...searchModules(parts, { query })])];
  }
  const offset = Math.max(0, q.offset ?? 0);
  return { total: parts.length, parts: parts.slice(offset, q.limit === undefined ? undefined : offset + Math.max(0, q.limit)) };
}

/** The library and the group a part comes from; undefined for a part no library makes. */
export function libraryOfPart(moduleId: string): { library: LibraryOutline; group: LibraryGroup } | undefined {
  // A board component of any value belongs to the kind it is made as, though the list shows one value of it.
  const component = parseStandardId(moduleId);
  const kind = component && `${component.family.family}.${component.technology.id}`;
  for (const { outline, byGroup } of all().values()) {
    for (const group of outline.groups) if (kind ? group.id === kind : byGroup.get(group.id)!.some((def) => def.id === moduleId)) return { library: outline, group };
  }
  return undefined;
}
