import { Bot, CornerDownLeft, MessageSquareText, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { annotationPlaceName, type Annotation, type AnnotationStatus } from '@core/annotations';
import { dispatch, useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';
import { NoteMic } from './NoteMic';
import { revealNote } from './reveal';
import { targetNow } from './targets';
import { TargetIcon } from './TargetIcon';

const NO_NOTES: Annotation[] = [];
const STATUS: Record<Exclude<AnnotationStatus, 'queued'>, string> = { received: 'Taken', working: 'Being done', done: 'Done' };
const time = (iso: string): string => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** One note, its text edited where it stands: saved when it changed and the field is left, or with Ctrl+Enter. */
function NoteCard({ note }: { note: Annotation }) {
  const [text, setText] = useState(note.text);
  const [voice, setVoice] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const changed = text.trim() !== note.text && !!text.trim();
  const save = () => { if (changed) void dispatch({ type: 'annotation.edit', id: note.id, text, ...(voice ? { voice: true } : {}) }); };
  const taken = note.status !== 'queued';
  const show = () => { useAnnotate.getState().setDialog(false); revealNote(note); };
  return (
    <div className={`note-card ${taken ? 'taken' : ''}`}>
      <div className="note-card-head">
        <button className="note-target link" title="Show it where it is" onClick={show}>
          <TargetIcon kind={note.target.kind} />
          <span>{note.target.label}</span>
        </button>
        <span className="note-card-meta">{note.id} · {annotationPlaceName(note.place)} · {time(note.editedAt ?? note.createdAt)}</span>
        <span className="grow" />
        {taken
          ? <span className={`note-status ${note.status}`}><Bot size={12} />{STATUS[note.status as Exclude<AnnotationStatus, 'queued'>]}</span>
          : <span className="note-status waiting" title={note.sentAt ? 'An answer to the agent carried it' : 'The agent has not called a tool since'}>{note.sentAt ? 'Sent to the agent' : 'Waiting'}</span>}
        <button className="note-icon-btn danger" title="Delete this note" onClick={() => void dispatch({ type: 'annotation.remove', ids: [note.id] })}><Trash2 size={13} /></button>
      </div>
      <textarea
        ref={field}
        className="note-field"
        dir="auto"
        rows={Math.min(8, Math.max(2, text.split('\n').length))}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } }}
      />
      {note.reply && <div className="note-reply" dir="auto"><Bot size={12} /><span>{note.reply}</span></div>}
      {(changed || voice) && (
        <div className="note-card-foot">
          <NoteMic field={field} text={text} said={(said) => { setText(said); setVoice(true); }} onState={() => undefined} />
          <span className="note-hint">{taken ? 'Saved, it goes back into the queue for the agent' : 'Ctrl+Enter or click outside to save'}</span>
          <button className="note-send" disabled={!changed} onClick={save}>Save <CornerDownLeft size={13} /></button>
        </div>
      )}
    </div>
  );
}

/**
 * Every note for the agent, large (brief 204): a new one written here about what the place in front has picked, those waiting
 * for the agent — edited where they stand —, and those the agent took, with where it stands and what it said.
 */
export function AnnotationsDialog() {
  const open = useAnnotate((s) => s.dialog);
  const notes = useApp((s) => s.project?.annotations ?? NO_NOTES);
  const workspace = useApp((s) => s.workspace);
  const [draft, setDraft] = useState('');
  const [voice, setVoice] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  // Opened, it takes the keyboard — a new note is written at once — and Escape closes it wherever the focus was.
  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopImmediatePropagation(); e.preventDefault(); useAnnotate.getState().setDialog(false); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  if (!open) return null;
  const close = () => useAnnotate.getState().setDialog(false);
  const target = targetNow(workspace);
  const queued = notes.filter((note) => note.status === 'queued');
  const taken = notes.filter((note) => note.status !== 'queued').reverse();
  const done = taken.filter((note) => note.status === 'done');
  const add = async () => {
    if (!draft.trim()) return;
    if (await dispatch({ type: 'annotation.add', text: draft, place: workspace, target, ...(voice ? { voice: true } : {}) })) { setDraft(''); setVoice(false); }
  };
  return createPortal(
    <div className="backdrop annotate-ui" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog notes-dialog" role="dialog" aria-label="Notes for the agent" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
        <div className="dialog-head">
          <span className="notes-dialog-mark"><MessageSquareText size={16} /></span>
          <h2>Notes for the agent</h2>
          <span className="notes-dialog-count">{queued.length} waiting · {taken.length} taken</span>
          <span className="grow" />
          <button className="note-icon-btn" title="Close (Esc)" onClick={close}><X size={16} /></button>
        </div>
        <div className="dialog-body notes-dialog-body">
          <div className="note-card new">
            <div className="note-card-head">
              <span className="note-target"><TargetIcon kind={target.kind} /><span>{target.label}</span></span>
              <span className="note-card-meta">A new note, about what {annotationPlaceName(workspace)} has picked</span>
            </div>
            <textarea ref={field} className="note-field" dir="auto" rows={3} value={draft} placeholder="What should the agent do?" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void add(); } }} />
            <div className="note-card-foot">
              <NoteMic field={field} text={draft} said={(said) => { setDraft(said); setVoice(true); }} onState={() => undefined} />
              <span className="note-hint">Enter to queue · Shift+Enter for a new line</span>
              <button className="note-send" disabled={!draft.trim()} onClick={() => void add()}>Queue <CornerDownLeft size={13} /></button>
            </div>
          </div>
          <h4>Waiting for the agent <span>{queued.length}</span></h4>
          {queued.length ? queued.map((note) => <NoteCard key={note.id + note.text} note={note} />) : <p className="notes-empty">Nothing waits. Turn on Annotate, click a part, a pin, a track or a line, and write what the agent should do with it.</p>}
          <h4>
            Taken by the agent <span>{taken.length}</span>
            {done.length > 0 && <button className="notes-clear" onClick={() => void dispatch({ type: 'annotation.remove', ids: done.map((note) => note.id) })}>Clear the {done.length} done</button>}
          </h4>
          {taken.length ? taken.map((note) => <NoteCard key={note.id + note.text} note={note} />) : <p className="notes-empty">The agent takes a note when it has read it, and says when it is done.</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
