import { useApp } from '@/state/store';

/** Short messages that fade by themselves: an error from the server, something an agent did. */
export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Shown until the server has greeted the window. */
export function Connecting() {
  return (
    <div className="offline">
      <div>
        <div className="spinner" />
        <div style={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}>Connecting to Robot Studio…</div>
        <div className="small">The studio core runs inside the desktop app. Start it with “npm run dev”.</div>
      </div>
    </div>
  );
}
