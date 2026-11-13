import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useApp } from '@/state/store';

/** What agents have done through MCP, newest at the bottom, as it happens. */
export function ActivityFeed() {
  const activity = useApp((s) => s.activity);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // scrollIntoView returns a Promise in current Chromium — it must not leak out of the effect.
    end.current?.scrollIntoView({ block: 'end' });
  }, [activity.length]);
  if (!activity.length) {
    return (
      <div className="bottom-empty">
        No agent has called a tool yet.{' '}
        <a style={{ color: 'var(--agent)', cursor: 'pointer' }} onClick={() => setMcpDialog(true)}>
          Connect an AI agent
        </a>{' '}
        and its work shows up here, live.
      </div>
    );
  }
  return (
    <>
      {activity.map((a) => (
        <div className="log-row" key={a.id} title={a.error ?? a.summary}>
          <span className="t">{new Date(a.time).toLocaleTimeString([], { hour12: false })}</span>
          {a.ok ? <Check size={12} style={{ color: 'var(--ok)' }} /> : <X size={12} style={{ color: 'var(--err)' }} />}
          <span className={`tool ${a.write ? '' : 'read'}`}>{a.tool}</span>
          <span className={`args ${a.ok ? '' : 'err'}`}>{a.ok ? a.summary : a.error}</span>
          <span className="ms">{a.ms} ms</span>
        </div>
      ))}
      <div ref={end} />
    </>
  );
}
