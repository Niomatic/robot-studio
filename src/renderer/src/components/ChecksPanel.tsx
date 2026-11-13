import { Bot, Check, CircleAlert, Info, Loader, TriangleAlert, User } from 'lucide-react';
import { useState } from 'react';
import type { DiagnosticEvent } from '@core/diagnostics';
import type { Issue } from '@core/types';
import { useApp, useIssues } from '../store';

const SEVERITY_ICON = { error: CircleAlert, warning: TriangleAlert, info: Info } as const;

function IssueRow({ issue, resolved = false }: { issue: Issue; resolved?: boolean }) {
  const select = useApp((s) => s.select);
  const Icon = resolved ? Check : SEVERITY_ICON[issue.severity];
  return (
    <div className={`issue-row ${resolved ? 'resolved' : ''}`} onClick={() => issue.parts?.length && select(issue.parts)} title={issue.parts?.length ? 'Click to select the parts involved' : undefined}>
      <Icon size={14} className={resolved ? 'sev-ok' : `sev-${issue.severity}`} />
      <span style={{ userSelect: 'text' }}>{issue.message}</span>
      <span className="code">{issue.code}</span>
    </div>
  );
}

/** One change to the project and what it did to the list of issues. */
function EventRows({ event }: { event: DiagnosticEvent }) {
  const agent = event.origin === 'mcp';
  return (
    <>
      <div className="issue-event">
        {agent ? <Bot size={12} style={{ color: 'var(--agent)' }} /> : <User size={12} />}
        <span className={agent ? 'who agent' : 'who'}>{agent ? 'Agent' : event.origin === 'ui' ? 'You' : 'Project opened'}</span>
        <span className="t">{new Date(event.time).toLocaleTimeString([], { hour12: false })}</span>
        <span className="t">
          {event.appeared.length > 0 && `${event.appeared.length} new`}
          {event.appeared.length > 0 && event.resolved.length > 0 && ' · '}
          {event.resolved.length > 0 && `${event.resolved.length} resolved`}
        </span>
      </div>
      {event.appeared.map((issue, i) => (
        <IssueRow key={`a${i}`} issue={issue} />
      ))}
      {event.resolved.map((issue, i) => (
        <IssueRow key={`r${i}`} issue={issue} resolved />
      ))}
    </>
  );
}

/** The open design issues, or the log of how each change (the person's or an agent's) moved them. */
export function ChecksPanel() {
  const issues = useIssues();
  const log = useApp((s) => s.diagnostics?.log);
  const pending = useApp((s) => s.diagnostics?.pending ?? true);
  const [history, setHistory] = useState(false);
  return (
    <>
      <div className="checks-bar">
        <button className={`chip ${history ? '' : 'on'}`} onClick={() => setHistory(false)}>
          Open issues
        </button>
        <button className={`chip ${history ? 'on' : ''}`} onClick={() => setHistory(true)}>
          History
        </button>
        {pending && (
          <span className="checking">
            <Loader size={12} className="spin" /> analysing the design…
          </span>
        )}
      </div>
      {history ? (
        log?.length ? (
          [...log].reverse().map((event) => <EventRows key={event.id} event={event} />)
        ) : (
          <div className="bottom-empty">Nothing has appeared or been resolved yet.</div>
        )
      ) : issues.length ? (
        issues.map((issue, i) => <IssueRow key={i} issue={issue} />)
      ) : (
        <div className="bottom-empty">{pending ? 'Analysing…' : 'No issues — the electrical rules pass and no two parts occupy the same space.'}</div>
      )}
    </>
  );
}
