import { searchModules, type CatalogQuery } from '../catalog';
import type { ModuleDef } from '../types';
import { bearingByDesignation, bearingModule, bearingParts, bearingsStarting } from './bearings';
import { fastenerModule, fastenerParts, fastenersNamed } from './fasteners';
import { standardModule } from './standard';

/**
 * The parts of the standard libraries that are made rather than listed (briefs 134, 148): a
 * board component from its choice of package and value, a bearing from its row, a fastener from
 * its row and a standard length. Every lookup of a module ends here, so a project can name any
 * of them by id.
 */
export const libraryModule = (id: string): ModuleDef | undefined => standardModule(id) ?? bearingModule(id) ?? fastenerModule(id);

const mechanical = (q: CatalogQuery) => !q.domain || q.domain === 'mechanical';
const bearings = (q: CatalogQuery) => mechanical(q) && (!q.category || q.category === 'bearing');
const fasteners = (q: CatalogQuery) => mechanical(q) && (!q.category || q.category === 'fastener');

/**
 * The mechanical parts of the libraries that match a search, best first: the part a
 * designation names ("6204-2RS", "NU 204 ECP", "ISO 4762 M4x16", "DIN 471 20"), then the
 * bearings whose designation starts with what was typed ("620"), then whatever matches every
 * word the way the catalogue is searched. Without a query: all of them, in the order of their tables.
 */
export function searchLibrary(q: CatalogQuery): ModuleDef[] {
  const everything = [...(bearings(q) ? bearingParts().map((part) => part.def) : []), ...(fasteners(q) ? fastenerParts().map((part) => part.def) : [])];
  const query = (q.query ?? '').trim();
  if (!query || !everything.length) return everything;
  return [...new Set([...namedParts(q), ...searchModules(everything, { query })])];
}

/** The parts a query names by designation, or by the start of one — best first. */
export function namedParts(q: CatalogQuery): ModuleDef[] {
  const query = (q.query ?? '').trim();
  if (!query) return [];
  const named = new Set<ModuleDef>();
  // A fastener is named by its standard or its kind with a size: a query that does so means it.
  if (fasteners(q)) for (const part of fastenersNamed(query)) named.add(part.def);
  if (bearings(q)) {
    const whole = bearingByDesignation(query);
    if (whole) named.add(whole.def);
    for (const word of query.split(/\s+/)) {
      // A word with a digit may be a designation, or the start of one.
      if (!/\d/.test(word)) continue;
      const exact = bearingByDesignation(word);
      if (exact) named.add(exact.def);
      for (const part of bearingsStarting(word)) named.add(part.def);
    }
  }
  return [...named];
}

/**
 * A whole catalogue searched as one: the modules that are listed (the catalogue, a project's own
 * parts) and the ones the libraries make. The part a query names by its designation comes first,
 * then what is listed, then the rest of the libraries.
 */
export function searchCatalog(listed: ModuleDef[], q: CatalogQuery): ModuleDef[] {
  const seen = new Set<string>();
  return [...namedParts(q), ...searchModules(listed, q), ...searchLibrary(q)].filter((m) => !seen.has(m.id) && seen.add(m.id));
}
