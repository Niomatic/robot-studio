import { useId, type ReactNode } from 'react';

/**
 * The head of a section of the Build place (brief 205): a yellow folder with the section's picture on a label on its
 * front — the machine a shop's parts come off, a board, a group of bought parts —, so that a head is never taken for
 * one of the things under it (a machine row, a part). The folder is a thing of its own, the same yellow in both themes.
 */
export function SectionFolder({ children, size = 68 }: { children: ReactNode; size?: number }) {
  const id = useId();
  return (
    <span className="bf" style={{ width: size, height: Math.round(size * 0.86) }} aria-hidden="true">
      <svg viewBox="0 0 72 62" width="100%" height="100%">
        <defs>
          <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd866" />
            <stop offset="1" stopColor="#f4b52e" />
          </linearGradient>
          <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9a514" />
            <stop offset="1" stopColor="#d08c06" />
          </linearGradient>
        </defs>
        {/* The back with its tab, a sheet of paper in it, and the front. */}
        <path d="M6 3h18.5a4 4 0 0 1 3 1.4L31 8.5h35a4 4 0 0 1 4 4V56a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill={`url(#${id}-back)`} />
        <rect x="8" y="11" width="56" height="30" rx="2.5" fill="#fffdf6" />
        <path d="M8 15.5h40" stroke="#e9dcc0" strokeWidth="1.2" />
        <path d="M2 21.5a4 4 0 0 1 4-4h60a4 4 0 0 1 4 4V56a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" fill={`url(#${id}-front)`} />
        <path d="M6.5 18.6h59" stroke="#fff3c4" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
      </svg>
      <span className="bf-label">{children}</span>
    </span>
  );
}

/** A section's head: its folder, its name and what it is in a line, and how much it holds. */
export function SectionHead({ folder, title, line, count, unit, sub, children }: { folder: ReactNode; title: ReactNode; line?: ReactNode; count?: number; unit?: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="bd-sect-head">
      <SectionFolder>{folder}</SectionFolder>
      <span className="bd-sect-text">
        <h2>{title}</h2>
        {line && <p>{line}</p>}
      </span>
      {children}
      {count !== undefined && (
        <span className="bd-sect-count">
          <b>{count}</b> {unit}
          {sub && <i>{sub}</i>}
        </span>
      )}
    </header>
  );
}
