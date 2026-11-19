import { useEffect, useState } from 'react';
import { useApp, useIssues } from '@/state/store';

/**
 * Is the robot all right? One word in the top bar; the list opens on a click. While the window has lost the studio that
 * answer is stale, and so is everything else on screen: it says so instead, in the same place, so the bar does not grow.
 */
export function HealthPill() {
  const connected = useApp((s) => s.connected);
  const issues = useIssues();
  const pending = useApp((s) => s.diagnostics?.pending ?? true);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const [tone, text] =
    errors > 0
      ? ['bad', `${errors} problem${errors > 1 ? 's' : ''}`]
      : warnings > 0
        ? ['warn', `${warnings} thing${warnings > 1 ? 's' : ''} to check`]
        : pending
          ? ['idle', 'Checking…']
          : ['ok', 'Ready'];
  if (!connected)
    return (
      <span className="pill bad" title="The window lost its connection to the studio and is trying again">
        <span className="dot" />
        Reconnecting…
      </span>
    );
  return (
    <button className={`pill ${tone} ${drawer === 'problems' ? 'on' : ''}`} title="What the design checks found — click for the list" onClick={() => setDrawer(drawer === 'problems' ? null : 'problems')}>
      <span className="dot" />
      {text}
    </button>
  );
}

/** How long after its last call an agent still counts as at work. */
const WORKING_MS = 5000;

/** Is an AI agent here, and is it doing something right now? Opens what it did — or, before any agent came, how one connects. */
export function AgentPill() {
  const last = useApp((s) => s.activity[s.activity.length - 1]);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    if (!last) return;
    const left = WORKING_MS - (Date.now() - new Date(last.time).getTime());
    setWorking(left > 0);
    if (left <= 0) return;
    const t = window.setTimeout(() => setWorking(false), left);
    return () => window.clearTimeout(t);
  }, [last]);
  return (
    <button
      className={`pill agent ${last ? '' : 'off'} ${drawer === 'activity' ? 'on' : ''}`}
      title={last ? 'What the AI agent did — click for the list' : 'AI agents connect through the built-in MCP server — click for how'}
      onClick={() => (last ? setDrawer(drawer === 'activity' ? null : 'activity') : setMcpDialog(true))}
    >
      <span key={last?.id ?? 0} className={`dot ${working ? 'pulse' : ''}`} />
      {working ? 'Agent working…' : last ? 'Agent connected' : 'Connect an agent'}
    </button>
  );
}
