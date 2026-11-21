import type { ReactNode } from 'react';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';

/** Floats at the bottom of a workspace-dock-area, or the window when there is no such area. */
export function WorkspaceDock({ label, className = '', fallback = false, children }: {
  label: string;
  className?: string;
  fallback?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`dock float workspace-dock ${className}`} role="group" aria-label={label}>
      {children && (
        <>
          <div className="workspace-dock-actions">{children}</div>
          <span className="sep" aria-hidden="true" />
        </>
      )}
      <AnnotateButton fallback={fallback} />
    </div>
  );
}
