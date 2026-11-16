import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { moduleGroup } from '@core/groups';
import { searchCatalog } from '@core/library';
import type { Category, PartGroup } from '@core/types';
import { useApp } from '@/state/store';
import { addModule } from './addModule';
import { CatalogFilters } from './CatalogFilters';
import { CatalogList } from './CatalogList';
import { ModuleDetails } from './ModuleDetails';

/**
 * Picking a part: the groups on the left narrow the catalogue, the list in the middle is
 * what matches, and the part that is picked is shown on the right with the button that
 * adds it. The catalogue holds the standard parts, the parts already designed for this robot and
 * what the standard libraries make — a bearing is found by the designation printed on it.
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
  const [pickedId, setPickedId] = useState<string | null>(null);
  // Where the part goes: by default, the sub-assembly the person was working in.
  const [into, setInto] = useState(() => useApp.getState().selectedAssembly ?? useApp.getState().focusAssembly ?? '');

  const all = useMemo(() => [...(custom ?? []), ...catalog], [catalog, custom]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the libraries in effect are not a value React sees: their revision is
  const matching = useMemo(() => searchCatalog(all, { query }), [all, query, libraryRev]);
  const shown = useMemo(() => matching.filter((m) => (!group || moduleGroup(m) === group) && (!category || m.category === category)), [matching, group, category]);
  // Something is always picked while the list has anything in it, so the right side never sits empty.
  const drawn = useMemo(() => shown.slice(0, SHOWN), [shown]);
  const picked = drawn.find((m) => m.id === pickedId) ?? drawn[0] ?? null;

  const add = async (id: string) => {
    if (await addModule(id, into || null)) onDone();
  };

  return (
    <div className="add-catalog">
      <CatalogFilters
        modules={matching}
        group={group}
        category={category}
        onGroup={(g) => {
          setGroup(g);
          setCategory(null);
        }}
        onCategory={setCategory}
      />
      <div className="add-list">
        <div className="search">
          <Search size={14} />
          <input autoFocus value={query} placeholder="Search: servo, 6204-2RS, M3x10 SHCS, ESP32…" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {errors.length > 0 && (
          <div className="add-warning">
            {errors.length} library file(s) could not be loaded: {errors.map((e) => `${e.file} (${e.error})`).join('; ')}
          </div>
        )}
        <CatalogList modules={drawn} more={shown.length - drawn.length} picked={picked?.id ?? null} query={query} onPick={setPickedId} onAdd={(id) => void add(id)} />
      </div>
      {picked ? <ModuleDetails def={picked} into={into} onInto={setInto} onAdd={() => void add(picked.id)} /> : <div className="add-details add-nothing">Pick a part to see it here.</div>}
    </div>
  );
}
