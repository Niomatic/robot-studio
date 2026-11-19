import { Minus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Annotation } from '@core/annotations';
import { dispatch, useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';
import { revealNote } from './reveal';

/** How many notes the queue shows beside the button; the rest are in the full list. */
const SHOWN = 3;
const NO_NOTES: Annotation[] = [];

/** Where the queue stands: off the side of the button that faces the work, aligned with the button's outer edge. */
interface Place { left?: number; right?: number; top?: number; bottom?: number }
function placeBeside(rect: DOMRect): Place {
  const below = rect.top + rect.height / 2 < window.innerHeight / 2;
  const fromRight = rect.left + rect.width / 2 > window.innerWidth / 2;
  return {
    ...(below ? { top: rect.bottom + 8 } : { bottom: window.innerHeight - rect.top + 8 }),
    ...(fromRight ? { right: Math.max(8, window.innerWidth - rect.right) } : { left: Math.max(8, rect.left) }),
  };
}

/** Follows an element on screen: its rectangle, measured again as the window or the element changes. */
function useRect(anchor: RefObject<HTMLElement | null>, active: boolean): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!active || !anchor.current) return;
    const el = anchor.current;
    let frame = 0;
    const measure = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setRect(el.getBoundingClientRect())); };
    setRect(el.getBoundingClientRect());
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    // A bar that centres itself (a dock) moves the button when its other tools come and go.
    const parent = el.closest('.dock, header, .ide-toolbar, [class*="command-actions"]');
    if (parent) observer.observe(parent);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [anchor, active]);
  return rect;
}

const when = (iso: string): string => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return minutes < 1 ? 'now' : minutes < 60 ? `${minutes} min` : minutes < 1440 ? `${Math.round(minutes / 60)} h` : new Date(iso).toLocaleDateString();
};

/**
 * The queue beside the button (brief 204): small, in the corner the button is in. While the mode is on it says what a click
 * does; it shows the newest notes waiting for the agent — a click goes to what one is about and edits it there —, how many
 * more there are, and how many the agent has taken; "⋯" opens the full list. It folds away to the count on the button.
 */
export function AnnotationTray({ anchor }: { anchor: RefObject<HTMLElement | null> }) {
  const notes = useApp((s) => s.project?.annotations ?? NO_NOTES);
  const mode = useAnnotate((s) => s.mode), hidden = useAnnotate((s) => s.trayHidden), composer = useAnnotate((s) => s.composer), dialog = useAnnotate((s) => s.dialog);
  const queued = notes.filter((note) => note.status === 'queued');
  const working = notes.filter((note) => note.status === 'received' || note.status === 'working').length;
  const shown = queued.slice(-SHOWN).reverse();
  // Folded away it shows again while annotating: its first line says what a click does.
  const visible = mode || (!hidden && (queued.length > 0 || working > 0));
  const rect = useRect(anchor, visible);
  // Where the queue stands, for a note edited from it: it opens beside the queue wherever the queue went.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect(), was = useAnnotate.getState().trayBox;
    const next = r ? { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) } : null;
    if (JSON.stringify(next) !== JSON.stringify(was)) useAnnotate.setState({ trayBox: next });
  });
  // Re-renders now and then so "2 min" stays true.
  const [, tick] = useState(0);
  useEffect(() => { if (!visible) return; const timer = window.setInterval(() => tick((n) => n + 1), 30_000); return () => window.clearInterval(timer); }, [visible]);
  // A note being written beside what it is about stands where the queue would: the queue steps aside meanwhile.
  // So does the whole list, which holds what the queue shows.
  if (!visible || !rect || dialog || (composer && composer.at !== 'tray')) return null;
  const { setDialog, setTrayHidden, open } = useAnnotate.getState();
  const edit = (note: Annotation) => {
    revealNote(note);
    open({ id: note.id, place: note.place, target: note.target, text: note.text, at: 'tray' });
  };
  return createPortal(
    <div ref={box} className="annotate-ui note-tray" role="region" aria-label="Notes for the agent" style={placeBeside(rect)}>
      <div className="note-tray-head">
        <span className="note-tray-title">{mode ? 'Click what a note is about' : 'For your AI agent'}</span>
        {mode && <kbd>Esc</kbd>}
        <span className="grow" />
        <button className="note-icon-btn" title={`Every note — ${notes.length} in all`} onClick={() => setDialog(true)}><MoreHorizontal size={14} /></button>
        <button className="note-icon-btn" title="Fold the queue away (the count stays on the button)" onClick={() => setTrayHidden(true)}><Minus size={14} /></button>
      </div>
      {shown.map((note) => (
        <div key={note.id} className={`note-row ${composer?.id === note.id ? 'editing' : ''}`}>
          <button className="note-row-main" title={`${note.target.label} — click to show it and edit the note`} onClick={() => edit(note)}>
            <span className="note-row-about">{note.target.label}</span>
            <span className="note-row-text" dir="auto">{note.text}</span>
          </button>
          <span className="note-row-meta" title={note.sentAt ? 'An answer to the agent carried it: the agent has it' : 'Waiting for the agent to call a tool'}>{note.sentAt ? 'sent' : when(note.createdAt)}</span>
          <span className="note-row-actions">
            <button className="note-icon-btn" title="Edit" onClick={() => edit(note)}><Pencil size={12} /></button>
            <button className="note-icon-btn danger" title="Delete this note" onClick={() => void dispatch({ type: 'annotation.remove', ids: [note.id] })}><Trash2 size={12} /></button>
          </span>
        </div>
      ))}
      {(queued.length > SHOWN || working > 0) && (
        <button className="note-tray-more" onClick={() => setDialog(true)}>
          {queued.length > SHOWN && <span>+{queued.length - SHOWN} more waiting</span>}
          {working > 0 && <span className="with-agent">{working} with the agent</span>}
        </button>
      )}
    </div>,
    document.body,
  );
}
