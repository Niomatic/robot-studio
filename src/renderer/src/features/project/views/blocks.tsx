import type { ReactNode } from 'react';
import { GROUP_INFO, PART_GROUPS } from '@core/groups';
import type { PackageListing } from '@core/package';
import type { PartGroup } from '@core/types';
import type { PackageFile } from '../treeModel';

/** What every overview of a file is given: the file, the package around it, and the ways to go elsewhere. */
export interface OverviewProps {
  file: PackageFile;
  listing: PackageListing;
  /** Picks another file of the package. */
  go(path: string): void;
  /** Shows this file itself, at a line. */
  showSource(line?: number): void;
}

/** The file of a module, a motion, a source file — so one view can lead to another. */
export const fileOf = {
  module: (listing: PackageListing, id: string) => listing.files.find((f) => f.holds === 'module' && f.id === id)?.path,
  motion: (listing: PackageListing, id: string) => listing.files.find((f) => f.holds === 'motion' && f.id === id)?.path,
  code: (listing: PackageListing, partId: string, path: string) => listing.files.find((f) => f.holds === 'code' && f.controller === partId && f.file === path)?.path,
  kind: (listing: PackageListing, kind: string) => listing.files.find((f) => f.kind === kind)?.path,
};

/** The page of an overview: one column, as wide as reads well. */
export function Page({ lead, children, wide }: { lead?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`pv ${wide ? 'wide' : ''}`}>
      {lead && <p className="pv-lead">{lead}</p>}
      {children}
    </div>
  );
}

export interface Stat {
  value: ReactNode;
  label: string;
  /** A colour token for the value: `var(--make)`. */
  tone?: string;
  title?: string;
}

/** A row of numbers, each with what it counts. */
export function Stats({ items }: { items: Stat[] }) {
  return (
    <div className="pv-stats">
      {items.map((item) => (
        <div key={item.label} className="pv-stat" title={item.title}>
          <b style={item.tone ? { color: item.tone } : undefined}>{item.value}</b>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A titled part of a page; `aside` sits at the right of the title. */
export function Block({ title, aside, children, flat }: { title: string; aside?: ReactNode; children: ReactNode; flat?: boolean }) {
  return (
    <section className="pv-block">
      <header>
        <h3>{title}</h3>
        {aside && <span className="pv-aside">{aside}</span>}
      </header>
      {flat ? children : <div className="pv-card">{children}</div>}
    </section>
  );
}

/** A small link to another file of the package; plain text when it has none. */
export function FileLink({ path, go, children, title }: { path?: string; go(path: string): void; children: ReactNode; title?: string }) {
  if (!path) return <span className="pv-tag">{children}</span>;
  return (
    <button className="pv-tag link" title={title ?? `Show ${path}`} onClick={() => go(path)}>
      {children}
    </button>
  );
}

/** Parts by standard group, as one thin bar in the groups' colours. */
export function GroupBar({ counts }: { counts: Record<PartGroup, number> }) {
  const shown = PART_GROUPS.filter((g) => counts[g] > 0);
  return (
    <span className="pv-groupbar" title={shown.map((g) => `${GROUP_INFO[g].label}: ${counts[g]}`).join(' · ')}>
      {shown.map((g) => (
        <span key={g} style={{ flexGrow: counts[g], background: `var(--group-${g})` }} />
      ))}
    </span>
  );
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
