import { Bot, Eraser, LayoutGrid, Send, ShieldQuestion, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StepStatus } from '@core/build';
import { EXTENSIONS_FOLDER } from '@core/extensions';
import type { Extension } from '@core/types';
import { runStatus } from '@/features/code/windows/runStatus';
import { request, useApp } from '@/state/store';
import { SheetHead } from './SheetHead';
import { ToolCard } from './ToolCard';
import { useExtensions, type Asking } from './useExtensions';

/**
 * Apps & tools (brief 133): what was made for this robot beside its design — a control panel, the installer
 * of one board, a script that builds its system image — each an app with its buttons. Agents add them;
 * the person runs them here, and reads what a program prints under the cards.
 */
export function ToolsSheet({ status }: { status: StepStatus }) {
  const extensions = useApp((s) => s.project!.extensions) ?? [];
  const tools = useExtensions();
  return (
    <>
      <SheetHead icon={LayoutGrid} title="Apps & tools" lead="Programs made for this robot that run on this computer — not the programs on its boards." status={status} />
      <div className="bd-body">
        {extensions.length ? (
          <div className="bd-tools">
            {extensions.map((extension) => (
              <ToolCard key={extension.id} extension={extension} tools={tools} />
            ))}
          </div>
        ) : (
          <div className="bd-tools-none">
            <Bot size={22} />
            <div>
              <b>Nothing has been made for this robot yet.</b>
              <p>
                Robot Studio does not know every board. When this robot needs something of its own — a panel to drive it, the installer of one particular board, a script that builds its system image — ask your AI agent for it. It adds the app
                here with a button to run it, and keeps its files in the project.
              </p>
            </div>
          </div>
        )}
        <ToolConsole extensions={extensions} />
        {extensions.length > 0 && (
          <p className="bd-note">
            These are <b>extensions</b> of the project: their files are in its <span className="mono">{EXTENSIONS_FOLDER}/</span> folder and travel with it. Robot Studio asks once before an app of a project runs on this computer.
          </p>
        )}
      </div>
      {tools.asking && <RunConfirm asking={tools.asking} answer={tools.answer} />}
    </>
  );
}

/** What the program a button started is printing: the Run console, where it is needed. */
function ToolConsole({ extensions }: { extensions: Extension[] }) {
  const run = useApp((s) => s.run);
  const text = useApp((s) => s.runText);
  const out = useRef<HTMLPreElement>(null);
  const [line, setLine] = useState('');
  useEffect(() => {
    out.current?.scrollTo({ top: out.current.scrollHeight });
  }, [text]);
  // A job of these buttons: a program of an extension, or the controller's Python file one of them runs.
  const ours = run?.kind === 'tool' || (run?.kind === 'run' && extensions.some((e) => e.actions.some((a) => a.kind === 'code' && a.partId === run.partId && a.path === run.path)));
  if (!run || !ours) return null;

  const state = runStatus(run);
  const send = () => {
    if (!line) return;
    void request('run.send', { text: line });
    setLine('');
  };
  return (
    <section className="bd-console">
      <header>
        <span className="bd-console-job">
          {run.label}
          {run.kind === 'run' && run.partId ? ` · ${run.partId}` : ''}
        </span>
        <span className={`bd-console-state ${state.tone}`}>{state.text}</span>
        {run.running && (
          <button className="icon-btn sm" title="Stop the program" onClick={() => void request('run.stop')}>
            <Square size={13} />
          </button>
        )}
        <button className="icon-btn sm" title="Clear" onClick={() => useApp.setState({ runText: '' })}>
          <Eraser size={13} />
        </button>
      </header>
      <pre ref={out}>{text}</pre>
      {run.running && (
        <footer>
          <input
            className="input mono"
            value={line}
            spellCheck={false}
            placeholder="Type a line for the program — Enter"
            onChange={(e) => setLine(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') send();
            }}
          />
          <button className="btn sm" disabled={!line} onClick={send}>
            <Send size={13} /> Send
          </button>
        </footer>
      )}
    </section>
  );
}

/** The first press of an app of this project on this computer: what would start, and the person's yes or no. */
function RunConfirm({ asking, answer }: { asking: Asking; answer(allow: boolean): void }) {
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
