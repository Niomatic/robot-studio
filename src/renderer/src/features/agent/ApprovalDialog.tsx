import { Bot, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { request, useApp } from '@/state/store';

/**
 * An agent asked for something that reaches the real world (flashing a board, a large
 * download). It waits until the person here allows or denies it.
 */
export function ApprovalDialog() {
  const pending = useApp((s) => s.approvals[0]);
  const more = useApp((s) => s.approvals.length - 1);
  const [remember, setRemember] = useState(false);
  if (!pending) return null;

  const answer = (allow: boolean) => {
    void request('approval.answer', { id: pending.id, allow, remember: allow && remember });
    setRemember(false);
  };

  return (
    <div className="backdrop">
      <div className="dialog" style={{ width: 'min(520px, calc(100vw - 48px))' }}>
        <div className="dialog-head">
          <ShieldAlert size={18} style={{ color: 'var(--warn)' }} />
          <h2>{pending.title}</h2>
        </div>
        <div className="dialog-body">
          <p style={{ color: 'var(--text)' }}>
            <Bot size={13} style={{ color: 'var(--agent)', verticalAlign: -2 }} /> {pending.detail}
          </p>
          {more > 0 && <p>{more} more request(s) are waiting behind this one.</p>}
          <div className="row" style={{ marginTop: 16 }}>
            {pending.kind === 'print' || pending.kind === 'addon' || pending.kind === 'python-package' || pending.kind === 'model-download' ? (
              // A file sent to a printer, a print started, and an add-on — a program — installed are asked for every time.
              <span className="grow" />
            ) : (
              <label className="check grow">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Allow {{ upload: 'uploads', install: 'installs', run: 'runs', deploy: 'deploys', files: 'copying files into the project', library: 'adding libraries' }[pending.kind]} without asking until Robot Studio restarts
              </label>
            )}
            <button className="btn" onClick={() => answer(false)}>
              Deny
            </button>
            <button className="btn primary" autoFocus onClick={() => answer(true)}>
              Allow
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
