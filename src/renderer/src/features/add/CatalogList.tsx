import { useMemo } from 'react';
import { CATEGORY_LABEL, type ModuleDef } from '@core/types';
import { PartRow } from './PartRow';

interface CatalogListProps {
  modules: ModuleDef[];
  /** How many more match than are drawn. */
  more: number;
  picked: string | null;
  query: string;
  onPick(id: string): void;
  onAdd(id: string): void;
}

/** The parts that match, under a heading per kind. A click shows one on the right; a double-click or + adds it. */
export function CatalogList({ modules, more, picked, query, onPick, onAdd }: CatalogListProps) {
  const sections = useMemo(() => {
    const map = new Map<string, ModuleDef[]>();
    for (const m of modules) {
      const title = `${CATEGORY_LABEL[m.category]} · ${m.subcategory ?? 'General'}`;
      const list = map.get(title);
      if (list) list.push(m);
      else map.set(title, [m]);
    }
    return [...map.entries()];
  }, [modules]);

  if (!modules.length) return <div className="add-nothing">{query ? `Nothing matches “${query}” here.` : 'There is nothing in this group yet.'}</div>;
  return (
    <div className="results">
      {sections.map(([title, list]) => (
        <div key={title}>
          <div className="lib-group">{title}</div>
          {list.map((m) => (
            <PartRow key={m.id} def={m} picked={picked === m.id} onPick={onPick} onAdd={onAdd} />
          ))}
        </div>
      ))}
      {more > 0 && <div className="add-more">And {more.toLocaleString('en-US')} more. Type the code on the part — 6204, NU205 — its size, 20x47, or its standard and size — ISO 4762 M4x16, DIN 471 20 — to find it.</div>}
    </div>
  );
}
