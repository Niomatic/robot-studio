import { ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import '@/ui/contextMenu.css';

/**
 * `detail` is a line under the label that says what the item does; `on` marks the one of a set of choices that is in effect;
 * `items` makes it a submenu that opens beside it (its `run` is then not used — `submenu` makes one);
 * `indent` sets it in by that many levels: a row of a small tree, such as the hierarchy a part sits in (brief 175);
 * `toggle` makes it a switch, drawn at its end, on or off (brief 184): a choosing it switches it.
 */
export type MenuItem = { label: string; icon?: ReactNode; hint?: string; detail?: string; on?: boolean; toggle?: boolean; disabled?: boolean; indent?: number; items?: MenuItem[]; run(): void } | 'separator';

/** An item that opens a submenu of `items` beside it; it cannot be chosen while none of them can. */
export const submenu = (label: string, icon: ReactNode, items: MenuItem[], detail?: string): MenuItem => ({ label, icon, items, ...(detail ? { detail } : {}), disabled: !items.some((item) => item !== 'separator' && !item.disabled), run: () => {} });

const KEEP = 4;
type Item = Exclude<MenuItem, 'separator'>;

/** One list of items: the menu itself, or a submenu beside its item (`beside`). Its keys stay its own. */
function MenuList({ items, title, header, at: pointer, beside, alignEnd, close, back }: { items: MenuItem[]; title?: string; header?: ReactNode; at?: { x: number; y: number }; beside?: DOMRect; alignEnd?: boolean; close(): void; back?(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState<{ index: number; rect: DOMRect; button: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    if (beside) {
      // A submenu stands beside its item, on the left when there is no room on the right.
      const right = beside.right - 2, left = beside.left - box.width + 2;
      setAt({ x: right + box.width + KEEP <= innerWidth ? right : Math.max(KEEP, left), y: Math.max(KEEP, Math.min(beside.top - 6, innerHeight - box.height - KEEP)) });
    } else {
      const x = pointer!.x - (alignEnd ? box.width : 0);
      setAt({ x: Math.max(KEEP, Math.min(x, innerWidth - box.width - KEEP)), y: Math.max(KEEP, Math.min(pointer!.y, innerHeight - box.height - KEEP)) });
    }
    const menu = ref.current!;
    (menu.querySelector<HTMLButtonElement>(':scope > button:not(:disabled)') ?? menu).focus();
  }, [pointer?.x, pointer?.y, beside, alignEnd]);
  const own = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>(':scope > button') ?? [])];
  const show = (index: number, button: HTMLElement) => setOpen((now) => now?.index === index ? now : { index, rect: button.getBoundingClientRect(), button });
  const keys = (e: React.KeyboardEvent) => {
    const all = own(), enabled = all.filter((button) => !button.disabled), i = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    const item = index >= 0 ? items.filter((entry) => entry !== 'separator')[index] as Item : undefined;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') enabled[(i + 1) % enabled.length]?.focus();
    else if (e.key === 'ArrowUp') enabled[(i - 1 + enabled.length) % enabled.length]?.focus();
    else if (e.key === 'ArrowRight' && item?.items) show(items.indexOf(item), document.activeElement as HTMLElement);
    else if (e.key === 'ArrowLeft' && back) back();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const sub = open && (items[open.index] as Item).items;
  return <>
    <div ref={ref} className="menu context-menu" role="menu" tabIndex={-1} aria-label={title} style={{ left: at?.x ?? -9999, top: at?.y ?? -9999 }} onKeyDown={keys} onContextMenu={(e) => e.preventDefault()}>
      {title && <div className="context-menu-title">{title}</div>}
      {header && <div className="context-menu-header">{header}</div>}
      {items.map((item, i) => item === 'separator' ? <hr key={i} /> : (
        <button key={i} role={item.toggle !== undefined ? 'menuitemcheckbox' : item.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.toggle ?? item.on} aria-haspopup={item.items ? 'menu' : undefined} aria-expanded={item.items ? open?.index === i : undefined}
          className={[item.on ? 'on' : '', item.items ? 'has-submenu' : '', open?.index === i ? 'open' : '', item.indent === undefined ? '' : 'tree-row'].filter(Boolean).join(' ') || undefined} disabled={item.disabled}
          style={item.indent ? { paddingLeft: 9 + item.indent * 13 } : undefined}
          onPointerEnter={(e) => { if (item.items && !item.disabled) show(i, e.currentTarget); else setOpen(null); }}
          onClick={(e) => { if (item.items) { show(i, e.currentTarget); return; } close(); item.run(); }}>
          {item.icon}{item.detail ? <span className="menu-text"><b>{item.label}</b><small>{item.detail}</small></span> : item.label}{item.hint && <span>{item.hint}</span>}{item.toggle !== undefined && <i className={'menu-switch' + (item.toggle ? ' on' : '')} aria-hidden="true" />}{item.items && <ChevronRight className="menu-chevron" size={13} />}
        </button>
      ))}
    </div>
    {sub && <MenuList key={open.index} items={sub} beside={open.rect} close={close} back={() => { const button = open.button; setOpen(null); button.focus(); }} />}
  </>;
}

/**
 * Actions that need not be at hand in a toolbar (brief 123), opened at the pointer or below an anchor button.
 * One look with the app's other menus; it stays inside the window, takes the arrow keys, Enter and
 * Escape, and closes on a click elsewhere, a scroll elsewhere or when the window loses focus. An item may open a submenu beside it.
 * `header` is drawn above the items, under the title: something to use rather than choose, such as the view cube (brief 186).
 */
export function ContextMenu({ x, y, anchor, title, header, items, close }: ({ x: number; y: number; anchor?: never } | { anchor: HTMLElement; x?: never; y?: never }) & { title?: string; header?: ReactNode; items: MenuItem[]; close(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: Event) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || (e.type === 'pointerdown' && anchor?.contains(target))) return;
      close();
    };
    const blur = () => close();
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('wheel', away, true);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('wheel', away, true); window.removeEventListener('blur', blur); };
  }, [anchor, close]);
  const rect = anchor?.getBoundingClientRect();
  return createPortal(<div ref={ref} className="context-menu-layer"><MenuList items={items} title={title} header={header} at={rect ? { x: rect.right, y: rect.bottom + KEEP } : { x: x!, y: y! }} alignEnd={!!rect} close={close} /></div>, document.body);
}
