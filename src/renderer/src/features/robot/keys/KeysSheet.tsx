import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { useApp } from '@/state/store';
import { keyLabel, rowsFor, type KeyGroup, type KeyRow } from './keymap';
import './keys.css';

const useSheet = create<{ open: boolean }>(() => ({ open: false }));

/** Opens the list of keys, or closes it when it is open (?, or "Keyboard shortcuts" in the view's menu). */
export const openKeys = (): void => useSheet.setState((s) => ({ open: !s.open }));

const COLUMNS: KeyGroup[][] = [['View'], ['Edit', 'Show and hide', 'Tools']];

/** The keys of a row: written once when they share their modifiers (Shift + ← → ↑ ↓), else one by one. */
function Keys({ row }: { row: KeyRow }) {
  const labels = row.keys.map(([chord]) => keyLabel(chord));
  const mods = row.keys.map(([chord]) => chord.slice(0, chord.lastIndexOf('+') + 1));
  const shared = labels.length > 2 && mods.every((m) => m === mods[0]) ? mods[0] : '';
  return (
    <span className="keys">
      {shared && <kbd>{keyLabel(shared.slice(0, -1))}</kbd>}
      {shared && <span className="plus">+</span>}
      {row.keys.map(([chord]) => (
        <kbd key={chord}>{keyLabel(chord.slice(shared.length))}</kbd>
      ))}
    </span>
  );
}

/**
 * Every key of the 3D view in this place (brief 144), drawn from the keymap the window acts by. The keys that
 * are SolidWorks' own carry its mark, so a SolidWorks user sees at once what works as they know it.
 */
export function KeysSheet() {
  const open = useSheet((s) => s.open);
  const workspace = useApp((s) => s.workspace);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => useSheet.setState({ open: false });

  useEffect(() => {
    if (!open) return;
    // Escape closes the list first, before it reaches the selection.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', away, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', away, true);
    };
  }, [open]);
  // Leaving the place closes it: another place has other keys.
  useEffect(() => close, [workspace]);

  if (!open) return null;
  const rows = rowsFor(workspace);
  return createPortal(
    <div ref={ref} className="keys-sheet float" role="dialog" aria-label="Keys of the 3D view">
      <header>
        <div>
          <h4>Keys of the 3D view</h4>
          <p>
            <span className="sw">SW</span> marks a SolidWorks default.
          </p>
        </div>
        <button className="icon-btn" title="Close (Esc)" onClick={close}>
          <X size={15} />
        </button>
      </header>
      <div className="cols">
        {COLUMNS.map((groups, i) => (
          <div key={i}>
            {groups.map((group) => {
              const list = rows.filter((r) => r.group === group);
              return list.length ? (
                <section key={group}>
                  <h5>{group}</h5>
                  {list.map((row) => (
                    <div key={row.label} className="row">
                      <span className="what">
                        {row.label}
                        {row.sw && <span className="sw" title="A SolidWorks default">SW</span>}
                      </span>
                      <Keys row={row} />
                    </div>
                  ))}
                </section>
              ) : null;
            })}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
