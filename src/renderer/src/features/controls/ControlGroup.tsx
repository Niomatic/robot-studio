import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface ControlGroupProps {
  icon: LucideIcon;
  label: string;
  /** What the group is, said when the cursor rests on its row. */
  what: string;
  count: number;
  open: boolean;
  onToggle(): void;
  /** What the open group says while it holds nothing. */
  none: string;
  children: ReactNode;
}

/**
 * A group of the outline's lower part — Controls, Connections. It looks and works like the
 * robot's groups above it (brief 84): a row with its icon and its count, folded until it is
 * clicked.
 */
export function ControlGroup({ icon: Icon, label, what, count, open, onToggle, none, children }: ControlGroupProps) {
  return (
    <>
      <div className={`tree-item group-row control-group ${count ? '' : 'no-parts'}`} title={what} onClick={onToggle}>
        <span className="fold">{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</span>
        <Icon size={15} />
        <span className="name">{label}</span>
        <span className="count">{count || '—'}</span>
      </div>
      {open && (count ? children : <div className="outline-none">{none}</div>)}
    </>
  );
}
