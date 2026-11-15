import { Eraser, Play, RotateCcw, Send, Square, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RunState } from '@core/protocol';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';
import { runAction } from '../ide/actions';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** How the job stands, in a few words. */
function status(run: RunState | null): { text: string; tone: 'run' | 'ok' | 'err' | 'idle' } {
  if (!run?.kind) return { text: 'Nothing has run yet', tone: 'idle' };
  if (run.running) return { text: run.kind === 'deploy' ? 'Copying…' : 'Running…', tone: 'run' };
  if (run.error) return { text: 'Could not start', tone: 'err' };
  if (run.exitCode === 0) return { text: run.kind === 'deploy' ? 'Deployed' : 'Finished', tone: 'ok' };
  return { text: run.exitCode === null ? 'Stopped' : `Exit code ${run.exitCode}`, tone: 'err' };
}

/**
 * Run (Alt+4, JetBrains' Run window): the console of the last job — a Python file run on this
 * computer, or a Raspberry Pi's files deployed to it — what it printed, a line to type into a
 * program that reads input, and Stop / Rerun.
 */
export function RunWindow() {
  const run = useApp((s) => s.run);
  const text = useApp((s) => s.runText);
  const out = useRef<HTMLPreElement>(null);
  const [line, setLine] = useState('');
  const st = status(run);

  useEffect(() => {
    void client.call<RunState & { text: string }>('run.state').then(({ text: printed, ...state }) => useApp.setState({ run: state, runText: printed }), () => undefined);
  }, []);
  useEffect(() => { out.current?.scrollTo({ top: out.current.scrollHeight }); }, [text]);

  const rerun = () => {
    if (!run?.partId) return;
    if (run.kind === 'deploy') void request('run.deploy', { partId: run.partId });
    else if (run.path) void request('run.python', { partId: run.partId, path: run.path });
  };
  const send = () => {
    if (!line) return;
    void request('run.send', { text: line });
    setLine('');
  };

  return (
    <ToolWindowFrame
      id="run"
      head={
        <div className="ide-run-head">
          {run?.kind && (
            <span className="job">
              {run.kind === 'deploy' ? <UploadCloud size={13} /> : <Play size={13} />}
              {run.label}
              {run.partId && <span className="muted"> · {run.partId}</span>}
            </span>
          )}
          <span className={`ide-run-state ${st.tone}`}>{st.text}</span>
          {run?.running ? (
            <button className="icon-btn sm" title="Stop (Ctrl+F2)" onClick={() => runAction('stop')}>
              <Square size={13} />
            </button>
          ) : (
            run?.kind && (
              <button className="icon-btn sm" title="Run it again" onClick={rerun}>
                <RotateCcw size={13} />
              </button>
            )
          )}
          <button className="icon-btn sm" title="Clear" onClick={() => useApp.setState({ runText: '' })}>
            <Eraser size={13} />
          </button>
        </div>
      }
    >
      <div className="ide-serial">
        <pre ref={out} className="ide-serial-out">
          {text || 'Shift+F10 runs the open Python file here, with the interpreter of the toolbar. A Raspberry Pi\'s files are deployed from the toolbar too, and what that prints comes here.'}
        </pre>
        {run?.kind === 'run' && run.running && (
          <div className="ide-serial-send">
            <input
              className="input mono"
              value={line}
              spellCheck={false}
              autoFocus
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
          </div>
        )}
      </div>
    </ToolWindowFrame>
  );
}
