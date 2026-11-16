import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { moduleGroup } from '@core/groups';
import { searchCatalog } from '@core/library';
import { libraryOutlines, libraryParts } from '@core/library/browse';
import type { Category, PartGroup } from '@core/types';
import { useApp } from '@/state/store';
import { addModule } from './addModule';
import { CatalogFilters } from './CatalogFilters';
import { CatalogList } from './CatalogList';
import { LibraryAbout, LibraryBrowser } from './LibraryBrowser';
import { ModuleDetails, type PartLook } from './ModuleDetails';

/**
 * Picking a part: the groups on the left narrow the catalogue, the list in the middle is
 * what matches, and the part that is picked is shown on the right with the button that
 * adds it. The catalogue holds the standard parts, the parts already designed for this robot and
 * what the standard libraries make — a bearing is found by the designation printed on it. A
 * library on the left opens instead: its groups, each onto its parts (brief 149).
 */

/** The list draws this many rows: the libraries hold thousands of parts, and a search narrows them. */
const SHOWN = 250;
export function CatalogPicker({ onDone }: { onDone: () => void }) {
  const catalog = useApp((s) => s.catalog);
  const custom = useApp((s) => s.project?.customModules);
  const errors = useApp((s) => s.libraryErrors);
  const libraryRev = useApp((s) => s.libraryRev);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<PartGroup | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  // A library that was asked for from elsewhere (the Libraries dialog) opens here — also while this dialog is open under that one.
  const asked = useApp((s) => s.addLibrary);
  const [libraryId, setLibraryId] = useState<string | null>(asked);
  const [family, setFamily] = useState<string | null>(null);
  useEffect(() => {
    if (!asked) return;
    setLibraryId(asked);
    setFamily(null);
    setQuery('');
    // Taken: asking for the same library again later is a new request.
    useApp.setState({ addLibrary: null });
  }, [asked]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  // How the picked part is looked at stays as it was set while one part after another is picked.
  const [look, setLook] = useState<PartLook>('3d');
  // Where the part goes: by default, the sub-assembly the person was working in.
  const [into, setInto] = useState(() => useApp.getState().selectedAssembly ?? useApp.getState().focusAssembly ?? '');

  const all = useMemo(() => [...(custom ?? []), ...catalog], [catalog, custom]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the libraries in effect are not a value React sees: their revision is
  const matching = useMemo(() => searchCatalog(all, { query }), [all, query, libraryRev]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  const libraries = useMemo(() => libraryOutlines(), [libraryRev]);
  const library = libraries.find((item) => item.id === libraryId) ?? null;
  const shown = useMemo(() => {
    if (!library) return matching.filter((m) => (!group || moduleGroup(m) === group) && (!category || m.category === category));
    // An open library: what the search finds in it, else the parts of the group that is open.
    if (query.trim()) return libraryParts(library.id, { query })?.parts ?? [];
    return family ? (libraryParts(library.id, { group: family })?.parts ?? []) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [matching, group, category, library, family, query, libraryRev]);
  // Something is always picked while the list has anything in it, so the right side never sits empty.
  const drawn = useMemo(() => shown.slice(0, SHOWN), [shown]);
  const picked = drawn.find((m) => m.id === pickedId) ?? drawn[0] ?? null;

  const add = async (id: string) => {
    if (await addModule(id, into || null)) onDone();
  };
  const leaveLibrary = () => {
    setLibraryId(null);
    setFamily(null);
  };

  return (
    <div className="add-catalog">
      <CatalogFilters
        modules={matching}
        group={group}
        category={category}
        onGroup={(g) => {
          leaveLibrary();
          setGroup(g);
          setCategory(null);
        }}
        onCategory={setCategory}
        libraries={libraries}
        library={library?.id ?? null}
        onLibrary={(id) => {
          setLibraryId(id);
          setFamily(null);
          setGroup(null);
          setCategory(null);
        }}
      />
      <div className="add-list">
        <div className="search">
          <Search size={14} />
          <input autoFocus value={query} placeholder={library ? `Search in ${library.name}…` : 'Search: servo, 6204-2RS, M3x10 SHCS, ESP32…'} spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {errors.length > 0 && (
          <div className="add-warning">
            {errors.length} library file(s) could not be loaded: {errors.map((e) => `${e.file} (${e.error})`).join('; ')}
          </div>
        )}
        {library ? (
          <LibraryBrowser library={library} query={query} group={family} onGroup={setFamily} parts={drawn} more={shown.length - drawn.length} picked={picked?.id ?? null} onPick={setPickedId} onAdd={(id) => void add(id)} />
        ) : (
          <CatalogList modules={drawn} more={shown.length - drawn.length} picked={picked?.id ?? null} query={query} onPick={setPickedId} onAdd={(id) => void add(id)} />
        )}
      </div>
      {picked ? (
        <ModuleDetails def={picked} into={into} onInto={setInto} onAdd={() => void add(picked.id)} look={look} onLook={setLook} />
      ) : library ? (
        <LibraryAbout library={library} />
      ) : (
        <div className="add-details add-nothing">Pick a part to see it here.</div>
      )}
    </div>
  );
}
