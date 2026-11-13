import { Bot, Check, Copy, HardDrive, X } from 'lucide-react';
import { useState } from 'react';
import { useApp, useIssues } from '../store';

export function StatusBar() {
  const connected = useApp((s) => s.connected);
  const info = useApp((s) => s.info);
  const project = useApp((s) => s.project)!;
  const filePath = useApp((s) => s.filePath);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  const issues = useIssues();
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  return (
    <footer className="statusbar">
      <span className={`item ${connected ? '' : 'err'}`}>
        <span className="dot" style={{ color: connected ? 'var(--ok)' : 'var(--err)' }} />
        {connected ? 'Live' : 'Reconnecting…'}
      </span>
      <span className="item btn-like agent" onClick={() => setMcpDialog(true)} title="MCP endpoint for AI agents">
        <Bot size={12} /> {info?.mcpUrl}
      </span>
      <span className="item">{project.parts.length} parts</span>
      <span className="item">{project.nets.length} nets</span>
      <span className="item">{project.mates.length} mates</span>
      {errors > 0 && <span className="item err">{errors} errors</span>}
      {warnings > 0 && <span className="item warn">{warnings} warnings</span>}
      <span className="grow" />
      <span className="item" title={`Autosaved to ${filePath}`}>
        <HardDrive size={12} />
        <span className="path">{filePath}</span>
      </span>
      <span className="item">v{info?.version}</span>
    </footer>
  );
}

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

export function McpDialog() {
  const open = useApp((s) => s.mcpDialog);
  const setOpen = useApp((s) => s.setMcpDialog);
  const info = useApp((s) => s.info);
  if (!open || !info) return null;
  const json = JSON.stringify({ mcpServers: { 'robot-studio': { type: 'http', url: info.mcpUrl } } }, null, 2);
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
          <p>
            Robot Studio runs an MCP server while it is open. Any MCP-capable agent on this computer can read the project, place and mate parts, wire the schematic, lay out the board and write firmware — and you watch it happen live. The
            server only listens on 127.0.0.1.
          </p>
          <h4>Endpoint (Streamable HTTP)</h4>
          <CodeBox text={info.mcpUrl} />
          <h4>Claude Code</h4>
          <CodeBox text={`claude mcp add --transport http robot-studio ${info.mcpUrl}`} />
          <h4>Any client that reads an MCP JSON config</h4>
          <CodeBox text={json} />
          <h4>Tools ({info.tools.length})</h4>
          <div className="tool-grid">
            {info.tools.map((t) => (
              <div key={t.name} style={{ display: 'contents' }}>
                <span className={`tn ${t.write ? '' : 'read'}`}>{t.name}</span>
                <span className="td">{t.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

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
