import { ChevronDown, MessageSquarePlus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';
import { AnnotationTray } from './AnnotationTray';
import './annotate.css';

/** How long the pointer rests on the button before it says what it is for. */
const EXPLAIN_AFTER_MS = 350;

/** What the button is for, said when the pointer rests on it (brief 209): the note is the AI agent's to read, with what it is about. */
function Explanation({ anchor, mode, queued }: { anchor: DOMRect; mode: boolean; queued: number }) {
  const below = anchor.top + anchor.height / 2 < window.innerHeight / 2, fromRight = anchor.left + anchor.width / 2 > window.innerWidth / 2;
  const style = { ...(below ? { top: anchor.bottom + 8 } : { bottom: window.innerHeight - anchor.top + 8 }), ...(fromRight ? { right: Math.max(8, window.innerWidth - anchor.right) } : { left: Math.max(8, anchor.left) }) };
  return createPortal(
    <div className="annotate-ui note-explain" role="tooltip" style={style}>
      <div className="note-explain-head"><Sparkles size={13} />AI Annotate</div>
      <p>Point at a part, a pin, a track or a line of code — it lights up purple — click it, and write or say what you want done with it.</p>
      <p>Your AI agent reads the note together with exactly what it is about, where it was written and its details, so it understands what you mean and does it more directly.</p>
      <div className="note-explain-foot">{mode ? 'On — Esc or a click here stops it' : queued ? `${queued} note${queued > 1 ? 's' : ''} waiting for the agent — the arrow beside shows them` : 'Click to start'}</div>
    </div>,
    document.body,
  );
}

/**
 * The purple button of the notes for the agent (briefs 204, 209, 210): "AI Annotate", the same in every place, set where each place has
 * room for it — in its own bar, or floating in a corner where it has none (`floating`). Its main part switches the mode in which
 * what a click will pick lights up and a click writes a note on it; behind a line, how many notes wait for the agent and a chevron
 * that opens the queue — closed until it is asked for, so the place stays clear.
 */
export function AnnotateButton({ floating = false }: { floating?: boolean }) {
  const mode = useAnnotate((s) => s.mode), setMode = useAnnotate((s) => s.setMode);
  const trayOpen = useAnnotate((s) => s.trayOpen), setTrayOpen = useAnnotate((s) => s.setTrayOpen);
  const queued = useApp((s) => s.project?.annotations?.filter((note) => note.status === 'queued').length ?? 0);
  const host = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null);
  const [explain, setExplain] = useState<DOMRect | null>(null);
  const timer = useRef(0);
  // A place that has the button in its own bar says so: the corner stays empty.
  useEffect(() => (floating ? undefined : useAnnotate.getState().host()), [floating]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const rest = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => button.current && setExplain(button.current.getBoundingClientRect()), EXPLAIN_AFTER_MS); };
  const leave = () => { window.clearTimeout(timer.current); setExplain(null); };
  return (
    <span ref={host} className={`annotate-host annotate-ui ${floating ? 'floating' : ''}`}>
      <span className={`annotate-split ${mode ? 'on' : ''}`}>
        <button
          ref={button}
          className="annotate-btn"
          aria-label={mode ? 'AI Annotate is on: click what a note is about' : 'AI Annotate: write a note for your AI agent on a part, a pin, a track or a line'}
          aria-pressed={mode}
          onPointerEnter={rest}
          onPointerLeave={leave}
          onClick={() => { leave(); setMode(!mode); }}
        >
          <MessageSquarePlus size={15} />
          <span className="lbl"><b>AI</b> Annotate</span>
        </button>
        <span className="annotate-sep" aria-hidden />
        <button
          className={`annotate-queue-btn ${trayOpen ? 'open' : ''}`}
          title={trayOpen ? 'Close the notes' : queued ? `${queued} note${queued > 1 ? 's' : ''} waiting for the agent — show them` : 'Show the notes for the agent'}
          aria-label="Notes for the agent"
          aria-expanded={trayOpen}
          onClick={() => setTrayOpen(!trayOpen)}
        >
          {queued > 0 && <span className="annotate-count">{queued}</span>}
          <ChevronDown size={14} />
        </button>
      </span>
      {explain && <Explanation anchor={explain} mode={mode} queued={queued} />}
      <AnnotationTray anchor={host} />
    </span>
  );
}
