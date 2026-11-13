import type { ReactNode } from 'react';

/** A fold: the title is always there, what is under it opens on a click. Keeps the panel short for those who do not need the rest. */
export function Disclosure({ title, hint, open = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="disclosure" open={open}>
      <summary>
        {title}
        {hint && <span>{hint}</span>}
      </summary>
      {children}
    </details>
  );
}
