import type { ReactNode } from 'react';
import '@/ui/tabs.css';

export interface TabInfo<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  title?: string;
  /** Another kind of choice than the tabs before it: it stands apart, at the end of the row. */
  end?: boolean;
}

/** The app's tabs: a name beside each icon, always, and a line under the one in effect. */
export function Tabs<T extends string>({ tabs, tab, onPick, label, className = '' }: { tabs: TabInfo<T>[]; tab: T; onPick(id: T): void; label?: string; className?: string }) {
  return (
    <nav className={`tabs ${className}`} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={`tab${t.id === tab ? ' on' : ''}${t.end ? ' end' : ''}`} title={t.title} onClick={() => onPick(t.id)}>
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}
