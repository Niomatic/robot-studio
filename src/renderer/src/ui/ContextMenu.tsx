import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import '@/ui/contextMenu.css';

/** `detail` is a line under the label that says what the item does; `on` marks the one of a set of choices that is in effect. */
export type MenuItem = { label: string; icon?: ReactNode; hint?: string; detail?: string; on?: boolean; disabled?: boolean; run(): void } | 'separator';

/**
 * The menu a right-click opens (brief 123): the actions of what is under the pointer that need not be at hand
 * in a toolbar. One look with the app's other menus; it stays inside the window, takes the arrow keys, Enter and
 * Escape, and closes on a click elsewhere, a scroll or when the window loses focus.
 */
export function ContextMenu({ x, y, title, items, close }: { x: number; y: number; title?: string; items: MenuItem[]; close(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setAt({ x: Math.max(4, Math.min(x, innerWidth - box.width - 4)), y: Math.max(4, Math.min(y, innerHeight - box.height - 4)) });
    ref.current!.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [x, y]);
  useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const shut = () => close();
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('wheel', shut, true);
    window.addEventListener('blur', shut);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('wheel', shut, true); window.removeEventListener('blur', shut); };
  }, [close]);
  const keys = (e: React.KeyboardEvent) => {
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') buttons[(i + 1) % buttons.length]?.focus();
    else if (e.key === 'ArrowUp') buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return createPortal(
    <div ref={ref} className="menu context-menu" role="menu" aria-label={title} style={{ left: at.x, top: at.y }} onKeyDown={keys} onContextMenu={(e) => e.preventDefault()}>
      {title && <div className="context-menu-title">{title}</div>}
      {items.map((item, i) => item === 'separator' ? <hr key={i} /> : (
        <button key={i} role={item.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.on} className={item.on ? 'on' : undefined} disabled={item.disabled} onClick={() => { close(); item.run(); }}>
          {item.icon}{item.detail ? <span className="menu-text"><b>{item.label}</b><small>{item.detail}</small></span> : item.label}{item.hint && <span>{item.hint}</span>}
        </button>
      ))}
    </div>,
    document.body,
  );
}
