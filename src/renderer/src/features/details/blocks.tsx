import type { CSSProperties, ReactNode } from 'react';
import { GROUP_INFO } from '@core/groups';
import type { PartGroup } from '@core/types';
import { GroupIcon } from '@/ui/GroupIcon';

/** The pieces every tab of the Details panel is made of (brief 129): a titled block, a number as a tile, a bar. */

/** A block of the panel: a quiet title, something on its right, and what it holds. */
export function Block({ title, right, tone, children }: { title?: ReactNode; right?: ReactNode; tone?: 'bad' | 'warn'; children: ReactNode }) {
  return (
    <section className={`dt-block ${tone ?? ''}`}>
      {title !== undefined && (
        <h4>
          {title}
          {right !== undefined && <span className="right">{right}</span>}
        </h4>
      )}
      {children}
    </section>
  );
}

/** One number a person looks for first — a mass, a size, a count — with what it is and a line under it. */
export function Stat({ icon, label, value, sub, share, title, onClick }: { icon: ReactNode; label: string; value: ReactNode; sub?: ReactNode; share?: ReactNode; title?: string; onClick?(): void }) {
  const body = (
    <>
      <span className="k">
        {icon}
        {label}
      </span>
      <span className="v">{value}</span>
      {sub !== undefined && <span className="s">{sub}</span>}
      {share}
    </>
  );
  return onClick ? (
    <button className="dt-stat" title={title} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="dt-stat" title={title}>
      {body}
    </div>
  );
}

/** A share of a whole as a bar: 0 … 1. */
export function Meter({ value, tone }: { value: number; tone?: 'make' | 'accent' }) {
  return (
    <span className={`dt-meter ${tone ?? ''}`}>
      <i style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </span>
  );
}

/** A name and its value on one line; rows of these make a quiet table. */
export function Fact({ k, children, title }: { k: ReactNode; children: ReactNode; title?: string }) {
  return (
    <div className="dt-fact" title={title}>
      <span className="k">{k}</span>
      <span className="v">{children}</span>
    </div>
  );
}

/** Parts by standard group as one bar in the groups' colours, with what each stretch is under it. */
export function GroupBar({ counts }: { counts: { group: PartGroup; count: number }[] }) {
  const total = counts.reduce((n, c) => n + c.count, 0);
  if (!total) return null;
  return (
    <div className="dt-groups">
      <div className="bar">
        {counts.map(({ group, count }) => (
          <i key={group} style={{ flexGrow: count, background: `var(--group-${group})` } as CSSProperties} title={`${GROUP_INFO[group].label}: ${count}`} />
        ))}
      </div>
      <div className="legend">
        {counts.map(({ group, count }) => (
          <span key={group} title={GROUP_INFO[group].what}>
            <GroupIcon group={group} size={12} />
            {GROUP_INFO[group].label}
            <b>{count}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
