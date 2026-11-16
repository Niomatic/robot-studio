import { ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { LibraryGroup, LibraryOutline } from '@core/library/browse';
import type { ModuleDef } from '@core/types';
import { CatalogList } from './CatalogList';
import { PartRow } from './PartRow';

interface LibraryBrowserProps {
  library: LibraryOutline;
  query: string;
  /** The group that is open; null while the library shows its contents. */
  group: string | null;
  onGroup(group: string | null): void;
  /** The parts that are drawn: of the open group, or what the search found in the library. */
  parts: ModuleDef[];
  /** How many more there are than are drawn. */
  more: number;
  picked: string | null;
  onPick(id: string): void;
  onAdd(id: string): void;
}

/** Where a library comes from, in a few words. */
export const libraryOrigin = (library: LibraryOutline): string => {
  if (library.builtin) return 'Ships with Robot Studio';
  try {
    return `Added from ${new URL(library.source ?? '').host}`;
  } catch {
    return 'Added';
  }
};

function GroupRow({ group, open, onToggle }: { group: LibraryGroup; open: boolean; onToggle(): void }) {
  return (
    <button className={`lib-family ${open ? 'open' : ''}`} aria-expanded={open} onClick={onToggle}>
      <ChevronRight size={14} className="chevron" />
      <span className="txt">
        <span className="name">{group.name}</span>
        <span className="sub">{[group.standard, group.sizes].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="n">{group.parts.toLocaleString('en-US')}</span>
    </button>
  );
}

/**
 * One library opened in the Add dialog (brief 149): what it is, then its groups — a family of
 * fasteners, a kind of bearing — each of which opens onto its parts. A search looks through the
 * whole library instead. The part that is picked is shown on the right, like any other.
 */
export function LibraryBrowser({ library, query, group, onGroup, parts, more, picked, onPick, onAdd }: LibraryBrowserProps) {
  const opened = useRef<HTMLDivElement>(null);
  // The group that was open above has just folded, and the one that was clicked went with it: bring it back under the eye.
  useEffect(() => {
    const row = opened.current, list = row?.parentElement;
    if (!row || !list) return;
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (top < 0 || top > list.clientHeight - 90) list.scrollTop += top;
  }, [group]);
  const head = (
    <div className="lib-head">
      <div className="lib-head-name">
        {library.name} <span className="lib-version">{library.version}</span>
      </div>
      <div className="lib-head-facts">
        <span>{library.parts.toLocaleString('en-US')} parts</span>
        <span>{library.groups.length} groups</span>
        <span>{libraryOrigin(library)}</span>
      </div>
    </div>
  );
  if (query.trim()) {
    return (
      <>
        {head}
        <CatalogList modules={parts} more={more} picked={picked} query={query} onPick={onPick} onAdd={onAdd} />
      </>
    );
  }
  return (
    <>
      {head}
      <div className="results">
        {library.groups.map((item) => {
          const open = item.id === group;
          return (
            <div key={item.id} ref={open ? opened : undefined}>
              <GroupRow group={item} open={open} onToggle={() => onGroup(open ? null : item.id)} />
              {open && (
                <div className="lib-family-body">
                  <p className="lib-family-about">
                    {item.about}
                    {item.note && <span className="lib-family-note"> {item.note}</span>}
                  </p>
                  {parts.map((def) => (
                    <PartRow key={def.id} def={def} picked={picked === def.id} onPick={onPick} onAdd={onAdd} />
                  ))}
                  {more > 0 && <div className="add-more">And {more.toLocaleString('en-US')} more in this group. Search to narrow it: a size, a length, a designation.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** The right side while a library is open and no part is picked yet: the library itself. */
export function LibraryAbout({ library }: { library: LibraryOutline }) {
  return (
    <div className="add-details lib-about-panel">
      <div className="add-details-body">
        <div className="insp-title">{library.name}</div>
        <div className="facts">
          <span className="fact">{library.kind === 'electrical' ? 'Electrical' : 'Mechanical'} library</span>
          <span className="fact">Version {library.version}</span>
          <span className="fact">{libraryOrigin(library)}</span>
        </div>
        {library.description && <p className="desc">{library.description}</p>}
        <p className="desc muted">Open a group on the left to see its parts, or search the library: a part is shown here in 3D and as its dimension drawing.</p>
        {library.license && <p className="lib-licence">Licence: {library.license}</p>}
      </div>
    </div>
  );
}
