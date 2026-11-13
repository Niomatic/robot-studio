import { FolderOpen, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { searchModules } from '@core/catalog';
import { CATEGORY_LABEL, type Category, type ModuleDef } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { moduleSummary } from '@/ui/moduleText';

/** Adds one instance of a module — into the sub-assembly the user is working in, if any — and selects it. */
export async function addModule(moduleId: string): Promise<void> {
  const { selectedAssembly, focusAssembly, select } = useApp.getState();
  const assemblyId = selectedAssembly ?? focusAssembly ?? undefined;
  const r = await dispatch<{ id: string }>({ type: 'part.add', moduleId, ...(assemblyId ? { assemblyId } : {}) });
  if (r) select([r.id]);
}

export function Library() {
  const catalog = useApp((s) => s.catalog);
  const custom = useApp((s) => s.project?.customModules);
  const focus = useApp((s) => s.focusModule);
  const setFocus = useApp((s) => s.setFocusModule);
  const desktop = useApp((s) => s.info?.desktop);
  const errors = useApp((s) => s.libraryErrors);
  const close = useApp((s) => s.setAddingPart);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | null>(null);

  const all = useMemo(() => [...(custom ?? []), ...catalog], [catalog, custom]);
  const matching = useMemo(() => searchModules(all, { query }), [all, query]);
  const counts = useMemo(() => {
    const c = new Map<Category, number>();
    for (const m of matching) c.set(m.category, (c.get(m.category) ?? 0) + 1);
    return c;
  }, [matching]);
  const shown = useMemo(() => (category ? matching.filter((m) => m.category === category) : matching), [matching, category]);

  const groups = useMemo(() => {
    const map = new Map<string, ModuleDef[]>();
    for (const m of shown) {
      const key = `${CATEGORY_LABEL[m.category]} · ${m.subcategory ?? 'General'}`;
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    return [...map.entries()];
  }, [shown]);

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="panel-head">
        Add a part
        <span className="count">{shown.length}</span>
        {desktop && (
          <button className="icon-btn sm" title="Open the user library folder — drop module JSON files here" onClick={() => void request('library.reveal')}>
            <FolderOpen size={13} />
          </button>
        )}
        <button className="icon-btn sm" title="Back to the robot (Esc)" onClick={() => close(false)}>
          <X size={14} />
        </button>
      </div>
      <div className="search">
        <Search size={14} />
        <input autoFocus value={query} placeholder="Search: servo, bearing 8 mm, ESP32…" spellCheck={false} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </div>
      <div className="chips">
        <button className={`chip ${category === null ? 'active' : ''}`} onClick={() => setCategory(null)}>
          All <span className="n">{matching.length}</span>
        </button>
        {(Object.keys(CATEGORY_LABEL) as Category[])
          .filter((c) => counts.get(c))
          .map((c) => (
            <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(category === c ? null : c)}>
              {CATEGORY_LABEL[c]} <span className="n">{counts.get(c)}</span>
            </button>
          ))}
      </div>
      <div className="panel-body">
        {errors.length > 0 && (
          <div className="small" style={{ padding: '4px 12px 8px', color: 'var(--warn)' }}>
            {errors.length} library file(s) could not be loaded: {errors.map((e) => `${e.file} (${e.error})`).join('; ')}
          </div>
        )}
        {groups.map(([title, list]) => (
          <div key={title}>
            <div className="lib-group">{title}</div>
            {list.map((m) => (
              <div
                key={m.id}
                className="lib-item"
                style={focus === m.id ? { background: 'var(--bg-3)', borderLeftColor: 'var(--accent)' } : undefined}
                title={`${m.name}\nClick to inspect · double-click to add`}
                onClick={() => setFocus(m.id)}
                onDoubleClick={() => void addModule(m.id)}
              >
                <div className="ico">
                  <CategoryIcon category={m.category} />
                </div>
                <div className="txt">
                  <div className="name">{m.name}</div>
                  <div className="sub">{moduleSummary(m)}</div>
                </div>
                <button
                  className="icon-btn sm add"
                  title="Add to project"
                  onClick={(e) => {
                    e.stopPropagation();
                    void addModule(m.id);
                  }}
                >
                  <Plus size={15} />
                </button>
              </div>
            ))}
          </div>
        ))}
        {!shown.length && <div className="bottom-empty">Nothing matches “{query}”.</div>}
      </div>
      <div className="panel-foot">Click a part to read about it · double-click or + to add it</div>
    </div>
  );
}
