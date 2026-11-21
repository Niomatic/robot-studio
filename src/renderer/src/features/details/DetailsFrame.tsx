import { X } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '@/state/store';
import { Tabs, type TabInfo } from '@/ui/Tabs';
import { TextField } from '@/ui/TextField';

/** The head of the Details panel: what the thing is — its picture in its colour, its name (typed over to rename it), where it is — and the way out (none when the panel is `pinned`: part of its window). */
export function DetailsHead({ icon, tint, name, onRename, sub, action, pinned }: { icon: ReactNode; tint: string; name: string; onRename?(name: string): void; sub: ReactNode; action?: ReactNode; pinned?: boolean }) {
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
      {action}
      {!pinned && (
        <button className="icon-btn" title="Close (Esc)" onClick={() => setDetails(false)}>
          <X size={15} />
        </button>
      )}
    </header>
  );
}

/** The tabs of the panel: the app's tabs. */
export function DetailsTabs<T extends string>(props: { tabs: TabInfo<T>[]; tab: T; onPick(id: T): void }) {
  return <Tabs {...props} className="dt-tabs" />;
}

/** What a tab holds. It scrolls by itself, and starts at its top whenever it shows another thing or another tab. */
export function DetailsBody({ of, children }: { of: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [of]);
  return (
    <div ref={ref} className="dt-body workspace-dock-scroll" role="tabpanel">
      {children}
    </div>
  );
}
