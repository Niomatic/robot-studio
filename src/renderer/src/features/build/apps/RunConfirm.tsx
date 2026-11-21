import { ShieldQuestion } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { Asking } from '../useExtensions';

/** The first press of an app of this project on this computer: what would start, and the person's yes or no. */
export function RunConfirm({ asking, answer }: { asking: Asking; answer(allow: boolean): void }) {
  // Rendered at the top of the page: a dialog inside a floating panel is trapped in that panel's layer.
  return createPortal(
    <div className="backdrop" onKeyDown={(e) => e.key === 'Escape' && answer(false)}>
      <div className="dialog" style={{ width: 'min(540px, calc(100vw - 48px))' }}>
        <div className="dialog-head">
          <ShieldQuestion size={18} style={{ color: 'var(--warn)' }} />
          <h2>Run “{asking.title}” on this computer?</h2>
        </div>
        <div className="dialog-body">
          <p style={{ color: 'var(--text)' }}>
            <b>{asking.label}</b> — {asking.does}
          </p>
          <pre className="bd-confirm-cmd">{asking.command}</pre>
          <p className="bd-confirm-where mono">{asking.folder}</p>
          <p>It was added to this project by an AI agent, or by whoever made the project. Run it only if you trust where the project comes from. Robot Studio asks once for each app of a project.</p>
          <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => answer(false)}>
              Cancel
            </button>
            <button className="btn primary" autoFocus onClick={() => answer(true)}>
              Run
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
