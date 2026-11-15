import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { KEYMAP, type KeyGroup } from '../model/keymap';
import { matchScore } from '../model/match';

const GROUPS: KeyGroup[] = ['Search and go to', 'Code', 'Edit', 'Refactor', 'Build and upload', 'Tool windows'];

/** Every key of the Code place — JetBrains' default Windows keymap (IntelliJ IDEA 2026.3) — found as one types. */
export function KeymapSheet({ onClose }: { onClose(): void }) {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => KEYMAP.filter((b) => !query || matchScore(query, b.label) || b.keys.some((k) => k.toLowerCase().includes(query.toLowerCase()))), [query]);
  return createPortal(
    <div className="ide-pop-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ide-pop keymap" role="dialog" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
        <div className="ide-pop-head">
          <span className="ide-pop-title">Keymap — JetBrains (IntelliJ IDEA 2026.3, Windows)</span>
        </div>
        <label className="ide-pop-input">
          <input autoFocus spellCheck={false} placeholder="An action or a key" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="ide-keymap">
          {GROUPS.map((g) => {
            const list = rows.filter((b) => b.group === g);
            return list.length ? (
              <section key={g}>
                <h5>{g}</h5>
                {list.map((b) => (
                  <div key={b.id} className="r" title={b.jb ? 'A JetBrains default that the 2026.3 keymap page does not list' : undefined}>
                    <span>{b.label}</span>
                    <span className="keys">
                      {b.keys.map((k) => (
                        <kbd key={k}>{k}</kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </section>
            ) : null;
          })}
        </div>
        <div className="ide-pop-foot">
          <span>In a browser tab Chrome keeps Ctrl+W, Ctrl+N, Ctrl+T and Ctrl+Tab for itself; in the desktop window every key reaches the editor.</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
