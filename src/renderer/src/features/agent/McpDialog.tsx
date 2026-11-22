import { Bot, Check, Copy, List, X, Zap } from 'lucide-react';
import { useId, useState } from 'react';
import { useApp } from '@/state/store';
import '@/ui/tabs.css';
import './agentConnection.css';

const profiles = [
  { id: 'full', label: 'Full', Icon: List, description: 'Standard MCP connection with direct access to every tool.' },
  { id: 'compact', label: 'Compact', Icon: Zap, description: 'Starts with four tools and discovers the rest on demand. Use it for smaller context windows.' },
] as const;

function CodeBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="codebox">
      {text}
      <button
        className="icon-btn sm"
        title="Copy"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          });
        }}
      >
        {copied ? <Check size={13} style={{ color: 'var(--ok)' }} /> : <Copy size={13} />}
      </button>
    </div>
  );
}

/** How an agent connects to the built-in MCP server, and what it can do once connected: the dialog's body, and a page of Settings (brief 180). */
export function AgentConnection() {
  const info = useApp((s) => s.info);
  const [profile, setProfile] = useState<(typeof profiles)[number]['id']>('full');
  const connectionId = useId();
  if (!info) return null;
  return (
    <>
      <p>Connect a local MCP client to the open project while Robot Studio is running.</p>
      <nav
        className="tabs agent-connection-profiles"
        role="tablist"
        aria-label="MCP connection profile"
        onKeyDown={(event) => {
          let next: typeof profile;
          switch (event.key) {
            case 'Home': next = 'full'; break;
            case 'End': next = 'compact'; break;
            case 'ArrowLeft':
            case 'ArrowRight': next = profile === 'full' ? 'compact' : 'full'; break;
            default: return;
          }
          event.preventDefault();
          setProfile(next);
          event.currentTarget.querySelector<HTMLButtonElement>(`[data-profile="${next}"]`)?.focus();
        }}
      >
        {profiles.map(({ id, label, Icon }) => (
          <button
            key={id}
            id={`${connectionId}-${id}-tab`}
            type="button"
            role="tab"
            aria-controls={`${connectionId}-${id}-panel`}
            aria-selected={id === profile}
            tabIndex={id === profile ? 0 : -1}
            data-profile={id}
            className={`tab${id === profile ? ' on' : ''}`}
            onClick={() => setProfile(id)}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </nav>
      {profiles.map(({ id, description }) => {
        const url = id === 'full' ? info.mcpUrl : info.mcpCompactUrl;
        return (
          <div key={id} id={`${connectionId}-${id}-panel`} role="tabpanel" aria-labelledby={`${connectionId}-${id}-tab`} hidden={id !== profile}>
            {id === profile && <>
              <p>{description}</p>
              <h4>Endpoint (Streamable HTTP)</h4>
              <CodeBox text={url} />
              <h4>Claude Code</h4>
              <CodeBox text={`claude mcp add --transport http robot-studio ${url}`} />
              <h4>Streamable HTTP client configuration</h4>
              <CodeBox text={JSON.stringify({ mcpServers: { 'robot-studio': { type: 'http', url } } }, null, 2)} />
            </>}
          </div>
        );
      })}
      <h4>Tool catalog ({info.tools.length})</h4>
      <div className="tool-grid">
        {info.tools.map((t) => (
          <div key={t.name} style={{ display: 'contents' }}>
            <span className={`tn ${t.write ? '' : 'read'}`}>{t.name}</span>
            <span className="td">{t.description}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** How to connect an AI agent to the built-in MCP server, and what it can do once connected. */
export function McpDialog() {
  const open = useApp((s) => s.mcpDialog);
  const setOpen = useApp((s) => s.setMcpDialog);
  const info = useApp((s) => s.info);
  if (!open || !info) return null;
  return (
    <div className="backdrop" onMouseDown={() => setOpen(false)}>
      <div className="dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div className="brand-mark">
            <Bot size={15} strokeWidth={2.4} />
          </div>
          <h2>Connect an AI agent</h2>
          <span className="grow" />
          <button className="icon-btn" onClick={() => setOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body">
          <AgentConnection />
        </div>
      </div>
    </div>
  );
}
