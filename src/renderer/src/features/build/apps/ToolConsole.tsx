import { Eraser, Send, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Extension } from '@core/types';
import { runStatus } from '@/features/code/windows/runStatus';
import { request, useApp } from '@/state/store';

/** What the program a button started is printing: the Run console, where it is needed. */
export function ToolConsole({ extensions }: { extensions: Extension[] }) {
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
