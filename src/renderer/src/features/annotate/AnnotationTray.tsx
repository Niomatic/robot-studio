import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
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
    const parent = el.closest('.dock, .schematic-sheet-dock, .ide-toolbar, .cad-body, header');
    if (parent) observer.observe(parent);
    const area = el.closest('.workspace-dock-area');
    if (area) observer.observe(area);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [anchor, active]);
  return rect;
}

const when = (iso: string): string => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return minutes < 1 ? 'now' : minutes < 60 ? `${minutes} min` : minutes < 1440 ? `${Math.round(minutes / 60)} h` : new Date(iso).toLocaleDateString();
};

/**
 * The queue beside the button (briefs 204, 210): opened from the button's chevron, small, in the corner the button is in — closed
 * until it is asked for, and closed again by the chevron, Escape or a click elsewhere. While the mode is on it says what a click
 * does; it shows the newest notes waiting for the agent — a click goes to what one is about and edits it there —, how many more
 * there are, and how many the agent has taken; "⋯" opens the full list.
 */
export function AnnotationTray({ anchor }: { anchor: RefObject<HTMLElement | null> }) {
  const notes = useApp((s) => s.project?.annotations ?? NO_NOTES);
  const mode = useAnnotate((s) => s.mode), visible = useAnnotate((s) => s.trayOpen), composer = useAnnotate((s) => s.composer), dialog = useAnnotate((s) => s.dialog);
  const queued = notes.filter((note) => note.status === 'queued');
  const working = notes.filter((note) => note.status === 'received' || note.status === 'working').length;
  const shown = queued.slice(-SHOWN).reverse();
  const rect = useRect(anchor, visible);
  // Closed as a menu closes: by a click anywhere but the notes' own (the button, a note being written, the list), and by Escape —
  // which, while annotating, the mode's own key handler gives the queue first.
  useEffect(() => {
    if (!visible) return;
    const close = () => useAnnotate.getState().setTrayOpen(false);
    const onDown = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.('.annotate-ui')) close(); };
    const onKey = (e: KeyboardEvent) => {
      const state = useAnnotate.getState();
      if (e.key !== 'Escape' || e.defaultPrevented || state.mode || state.composer || state.dialog) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); };
  }, [visible]);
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
  const { setDialog, setTrayOpen, open } = useAnnotate.getState();
  // The whole list holds what the queue shows: the queue closes as it opens.
  const everything = () => { setTrayOpen(false); setDialog(true); };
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
        <button className="note-icon-btn" title={`Every note — ${notes.length} in all`} onClick={everything}><MoreHorizontal size={14} /></button>
      </div>
      {!shown.length && <p className="note-tray-empty">{mode ? 'Nothing waiting yet: click a part, a pin, a track or a line to write about it.' : 'Nothing waiting for the agent. Turn AI Annotate on and click what a note is about.'}</p>}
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
        <button className="note-tray-more" onClick={everything}>
          {queued.length > SHOWN && <span>+{queued.length - SHOWN} more waiting</span>}
          {working > 0 && <span className="with-agent">{working} with the agent</span>}
        </button>
      )}
    </div>,
    document.body,
  );
}
