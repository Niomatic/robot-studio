import { Bot, Eraser, LayoutGrid, Monitor, Send, Server, ShieldQuestion, Smartphone, Square, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EXTENSIONS_FOLDER, PLATFORM_INFO } from '@core/extensions';
import type { Extension, ExtensionPlatform } from '@core/types';
import { runStatus } from '@/features/code/windows/runStatus';
import { request, useApp } from '@/state/store';
import { SheetHead, type SheetProps } from './SheetHead';
import { ToolCard } from './ToolCard';
import { useExtensions, type Asking } from './useExtensions';

const PLATFORM_ICON: Record<ExtensionPlatform, LucideIcon> = { desktop: Monitor, server: Server, mobile: Smartphone };

/**
 * Step 5: the apps and tools that go with the robot (briefs 133, 174) — what was made for it beside its design,
 * by where it runs: on this computer, on a server, on a phone. Each is an app with its buttons — use it, build
 * it, deploy it. Agents add them; the person runs them here, and reads what a program prints under the cards.
 */
export function AppsSheet({ plan, status }: SheetProps) {
  const extensions = plan.apps.flatMap((g) => g.apps);
  const tools = useExtensions();
  return (
    <>
      <SheetHead step="apps" icon={LayoutGrid} title="Apps & tools" lead="What was made to go with this robot — a program on this computer, a site or service on a server, an app for a phone — to open, build or deploy from here." status={status} />
      <div className="bd-body">
        {plan.apps.map((group) => {
          const Icon = PLATFORM_ICON[group.platform];
          return (
            <section key={group.platform} className="bd-shop" id={`bd-apps-${group.platform}`}>
              <header className="bd-shop-head">
                <div className="bd-shop-icon">
                  <Icon size={17} />
                </div>
                <div className="bd-shop-text">
                  <h2>{PLATFORM_INFO[group.platform].label}</h2>
                  <p>{PLATFORM_INFO[group.platform].what}</p>
                </div>
                <div className="bd-shop-count">
                  <b>{group.apps.length}</b> {group.apps.length === 1 ? 'app' : 'apps'}
                </div>
              </header>
              <div className="bd-tools">
                {group.apps.map((extension) => (
                  <ToolCard key={extension.id} extension={extension} tools={tools} />
                ))}
              </div>
            </section>
          );
        })}
        {!extensions.length && (
          <div className="bd-tools-none">
            <Bot size={22} />
            <div>
              <b>Nothing has been made for this robot yet.</b>
              <p>
                A robot often needs more than its own programs: a panel on this computer to drive it, a site or a service on a server it reports to, an app for a phone. Robot Studio does not know every robot — ask your AI agent for what this one needs. It adds
                the app here, under where it runs, with buttons to open, build or deploy it, and keeps its files in the project.
              </p>
            </div>
          </div>
        )}
        <ToolConsole extensions={extensions} />
        {extensions.length > 0 && (
          <p className="bd-note">
            These are <b>extensions</b> of the project: their files are in its <span className="mono">{EXTENSIONS_FOLDER}/</span> folder and travel with it. A build or a deploy is a script of the app that runs on this computer. Robot Studio asks once before an app of a project runs
            here.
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
