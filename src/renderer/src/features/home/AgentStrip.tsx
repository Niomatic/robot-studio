import { Check, Copy, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/state/store';
import { ago } from './ago';

/** The studio's main purpose in one row (brief 4): agents connect here and design with you, live. */
export function AgentStrip() {
  const info = useApp((s) => s.info)!;
  const last = useApp((s) => s.activity[s.activity.length - 1]);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard.writeText(info.mcpUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  return (
    <div className="agent-strip">
      <span className="agent-ico">
        <Sparkles size={18} />
      </span>
      <div className="agent-text">
        <b>Design it with an AI agent</b>
        <span>
          Any MCP agent on this computer can build the robot with you — every change appears here as it happens.{' '}
          <em className={last ? 'seen' : ''}>{last ? `Last agent call ${ago(last.time)}.` : 'No agent has connected yet.'}</em>
        </span>
      </div>
      <button className="agent-url" title="Copy the address agents connect to" onClick={copy}>
        <code>{info.mcpUrl}</code>
        {copied ? <Check size={13} className="ok" /> : <Copy size={13} />}
      </button>
      <button className="btn" onClick={() => setMcpDialog(true)} title={`How to connect, and the ${info.tools.length} tools an agent gets`}>
        How to connect
      </button>
    </div>
  );
}
