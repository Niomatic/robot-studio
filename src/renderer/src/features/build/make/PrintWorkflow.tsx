import { Printer } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import './printWorkflow.css';

export function PrintWorkflow({ printer, slice, preview, send }: { printer?: ReactNode; slice: ReactNode; preview: ReactNode; send: ReactNode }) {
  return (
    <fieldset className="mk-print-workflow">
      <legend>
        <span><Printer size={14} aria-hidden="true" /> 3D printer</span>
      </legend>
      {printer && <div className="mk-print-target">{printer}</div>}
      <div className="mk-print-stages">
        <div className="mk-print-stage" role="group" aria-label="Slice and preview">
          {slice}
          {preview}
        </div>
        <div className="mk-print-stage" role="group" aria-label="Send">
          {send}
        </div>
      </div>
    </fieldset>
  );
}

export function PrintAction({ children, unavailable, title, primary, onClick }: { children: ReactNode; unavailable?: string; title?: string; primary?: boolean; onClick(): void }) {
  const hint = useId();
  return (
    <span className="mk-print-action">
      <button
        type="button"
        className={`btn sm${primary && !unavailable ? ' primary' : ''}`}
        title={unavailable ? undefined : title}
        aria-disabled={unavailable ? true : undefined}
        aria-describedby={unavailable ? hint : undefined}
        onClick={() => { if (!unavailable) onClick(); }}
      >
        {children}
      </button>
      {unavailable && <span className="mk-print-hint" id={hint} role="tooltip">{unavailable}</span>}
    </span>
  );
}
