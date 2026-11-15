import { X } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '@/state/store';
import { TextField } from '@/ui/TextField';

/** The head of the Details panel: what the thing is — its picture in its colour, its name (typed over to rename it), where it is — and the way out. */
export function DetailsHead({ icon, tint, name, onRename, sub }: { icon: ReactNode; tint: string; name: string; onRename?(name: string): void; sub: ReactNode }) {
  const setDetails = useApp((s) => s.setDetails);
  return (
    <header className="dt-head">
      <span className="dt-ico" style={{ '--dt-tint': tint } as CSSProperties}>
        {icon}
      </span>
      <div className="grow">
        {onRename ? <TextField className="dt-name" value={name} onCommit={onRename} /> : <div className="dt-name">{name}</div>}
        <div className="dt-sub">{sub}</div>
      </div>
      <button className="icon-btn" title="Close (Esc)" onClick={() => setDetails(false)}>
        <X size={15} />
      </button>
    </header>
  );
}

export interface TabInfo<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  title: string;
}

/** The tabs of the panel: a name beside each icon, always. */
export function DetailsTabs<T extends string>({ tabs, tab, onPick }: { tabs: TabInfo<T>[]; tab: T; onPick(id: T): void }) {
  return (
    <nav className="dt-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === tab} className={`dt-tab ${t.id === tab ? 'on' : ''}`} title={t.title} onClick={() => onPick(t.id)}>
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}

/** What a tab holds. It scrolls by itself, and starts at its top whenever it shows another thing or another tab. */
export function DetailsBody({ of, children }: { of: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [of]);
  return (
    <div ref={ref} className="dt-body" role="tabpanel">
      {children}
    </div>
  );
}
