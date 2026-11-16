import { useMemo } from 'react';
import { GROUP_INFO, PART_GROUPS, moduleGroup } from '@core/groups';
import { CATEGORY_LABEL, type Category, type ModuleDef, type PartGroup } from '@core/types';
import { Library } from 'lucide-react';
import { useApp } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';

interface CatalogFiltersProps {
  /** What the search left: the counts are of these. */
  modules: ModuleDef[];
  group: PartGroup | null;
  category: Category | null;
  onGroup(group: PartGroup | null): void;
  onCategory(category: Category | null): void;
}

/** Narrows the catalogue the way a robot is organised: by standard group, then by kind of part inside the group. */
export function CatalogFilters({ modules, group, category, onGroup, onCategory }: CatalogFiltersProps) {
  const setLibraries = useApp((s) => s.setLibrariesDialog);
  const counts = useMemo(() => {
    const groups = new Map<PartGroup, number>();
    const kinds = new Map<Category, number>();
    for (const m of modules) {
      const g = moduleGroup(m);
      groups.set(g, (groups.get(g) ?? 0) + 1);
      if (g === group) kinds.set(m.category, (kinds.get(m.category) ?? 0) + 1);
    }
    return { groups, kinds };
  }, [modules, group]);

  return (
    <nav className="add-filters">
      <button className={`add-filter ${group === null ? 'on' : ''}`} onClick={() => onGroup(null)}>
        All parts <span className="n">{modules.length.toLocaleString('en-US')}</span>
      </button>
      <h5>By group</h5>
      {PART_GROUPS.map((g) => {
        const n = counts.groups.get(g) ?? 0;
        return (
          <div key={g}>
            <button className={`add-filter ${group === g && !category ? 'on' : ''}`} disabled={!n} title={`${GROUP_INFO[g].what} — ${GROUP_INFO[g].holds}.`} onClick={() => onGroup(g)}>
              <GroupIcon group={g} size={15} />
              {GROUP_INFO[g].label} <span className="n">{n ? n.toLocaleString('en-US') : '—'}</span>
            </button>
            {group === g &&
              (Object.keys(CATEGORY_LABEL) as Category[])
                .filter((c) => counts.kinds.get(c))
                .map((c) => (
                  <button key={c} className={`add-filter sub ${category === c ? 'on' : ''}`} onClick={() => onCategory(category === c ? null : c)}>
                    {CATEGORY_LABEL[c]} <span className="n">{counts.kinds.get(c)!.toLocaleString('en-US')}</span>
                  </button>
                ))}
          </div>
        );
      })}
      <h5>Libraries</h5>
      <button className="add-filter" title="The standard libraries these parts come from, and adding more" onClick={() => setLibraries(true)}>
        <Library size={15} />
        Libraries…
      </button>
    </nav>
  );
}
