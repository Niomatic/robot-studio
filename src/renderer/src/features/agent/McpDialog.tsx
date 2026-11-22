import { Bot, Check, Copy, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/state/store';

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
  if (!info) return null;
  const json = JSON.stringify({ mcpServers: { 'robot-studio': { type: 'http', url: info.mcpCompactUrl } } }, null, 2);
  return (
    <>
      <p>
        Robot Studio runs an MCP server while it is open. Any MCP-capable agent on this computer can read the project, place and mate parts, move joints, wire the robot, lay out the board and write its code — and you watch it happen live. The
        server only listens on this computer (127.0.0.1).
      </p>
      <h4>Compact endpoint (Streamable HTTP)</h4>
      <CodeBox text={info.mcpCompactUrl} />
      <h4>Claude Code</h4>
      <CodeBox text={`claude mcp add --transport http robot-studio ${info.mcpCompactUrl}`} />
      <h4>Streamable HTTP client configuration</h4>
      <CodeBox text={json} />
      <h4>Full endpoint (direct tool calls)</h4>
      <CodeBox text={info.mcpUrl} />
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
