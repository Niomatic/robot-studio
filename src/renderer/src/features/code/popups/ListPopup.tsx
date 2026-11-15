import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { matchRange } from '../model/match';

export interface ListItem {
  key: string;
  group?: string;
  icon?: ReactNode;
  label: string;
  detail?: string;
  right?: ReactNode;
  run(): void;
}

interface ListPopupProps {
  title?: ReactNode;
  tabs?: string[];
  tab?: string;
  onTab?(tab: string): void;
  placeholder?: string;
  initial?: string;
  /** The rows for what is typed (already filtered and ordered). */
  items(query: string): ListItem[];
  footer?: ReactNode;
  width?: number;
  onClose(): void;
}

function Label({ text, query }: { text: string; query: string }) {
  const r = matchRange(query, text);
  if (!r) return <>{text}</>;
  return (
    <>
      {text.slice(0, r[0])}
      <b>{text.slice(r[0], r[1])}</b>
      {text.slice(r[1])}
    </>
  );
}

/**
 * A popup that lists what answers the text typed into it, as JetBrains' popups do: it floats
 * over the place with no veil, arrows move, Enter opens, Escape or a click elsewhere closes,
 * Tab goes to the next tab. Rendered at the top of the page so no panel's layer traps it.
 */
export function ListPopup({ title, tabs, tab, onTab, placeholder, initial = '', items, footer, width = 640, onClose }: ListPopupProps) {
  const [query, setQuery] = useState(initial);
  const [sel, setSel] = useState(0);
  const rows = useMemo(() => items(query), [items, query]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setSel(0), [query, tab]);
  useEffect(() => {
    list.current?.querySelector('.ide-pop-row.sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const pick = (k: number) => {
    const row = rows[k];
    if (!row) return;
    onClose();
    row.run();
  };
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') setSel((s) => Math.min(rows.length - 1, s + 1));
    else if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
    else if (e.key === 'PageDown') setSel((s) => Math.min(rows.length - 1, s + 10));
    else if (e.key === 'PageUp') setSel((s) => Math.max(0, s - 10));
    else if (e.key === 'Enter') pick(sel);
    else if (e.key === 'Escape') onClose();
    else if (e.key === 'Tab' && tabs && tab && onTab) onTab(tabs[(tabs.indexOf(tab) + (e.shiftKey ? tabs.length - 1 : 1)) % tabs.length]);
    else return;
    e.preventDefault();
  };

  let group: string | undefined;
  return createPortal(
    <div className="ide-pop-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ide-pop" style={{ width }} role="dialog" onKeyDown={onKey}>
        <div className="ide-pop-head">
          {tabs ? (
            <div className="ide-pop-tabs">
              {tabs.map((t) => (
                <button key={t} className={t === tab ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => onTab?.(t)}>
                  {t}
                </button>
              ))}
            </div>
          ) : (
            <span className="ide-pop-title">{title}</span>
          )}
        </div>
        <label className="ide-pop-input">
          <Search size={15} />
          <input autoFocus spellCheck={false} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} onFocus={(e) => e.target.select()} />
        </label>
        <div className="ide-pop-list" ref={list}>
          {rows.map((row, k) => {
            const head = row.group && row.group !== group ? row.group : null;
            group = row.group;
            return (
              <div key={row.key} style={{ display: 'contents' }}>
                {head && <div className="ide-pop-group">{head}</div>}
                <div className={`ide-pop-row${k === sel ? ' sel' : ''}`} onMouseMove={() => k !== sel && setSel(k)} onClick={() => pick(k)}>
                  {row.icon}
                  <span className="lb">
                    <Label text={row.label} query={query} />
                  </span>
                  {row.detail && <span className="dt">{row.detail}</span>}
                  {row.right && <span className="rt">{row.right}</span>}
                </div>
              </div>
            );
          })}
          {!rows.length && <div className="ide-pop-empty">{query ? `Nothing found for “${query}”.` : 'Nothing here yet.'}</div>}
        </div>
        <div className="ide-pop-foot">{footer ?? <><span>↑ ↓ move</span><span>Enter open</span><span>Esc close</span></>}</div>
      </div>
    </div>,
    document.body,
  );
}
