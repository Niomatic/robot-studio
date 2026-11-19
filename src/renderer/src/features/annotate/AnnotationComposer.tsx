import { CornerDownLeft, Trash2, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { annotationPlaceName } from '@core/annotations';
import { dispatch } from '@/state/store';
import { useAnnotate, type Composer } from './annotateStore';
import { NoteMic } from './NoteMic';
import { TargetIcon } from './TargetIcon';

const WIDTH = 360;
const GAP = 14;

/** Where the composer stands: beside the point clicked, inside the window — or beside the queue when a note is edited from it. */
function placeOf(at: Composer['at'], height: number, tray: { left: number; top: number; right: number; bottom: number } | null): { left: number; top: number } {
  const room = { w: window.innerWidth, h: window.innerHeight };
  if (at === 'tray') {
    if (tray) {
      const above = (tray.top + tray.bottom) / 2 > room.h / 2;
      const left = Math.min(Math.max(8, tray.right - WIDTH), room.w - WIDTH - 8);
      return { left, top: above ? Math.max(8, tray.top - height - 8) : Math.min(room.h - height - 8, tray.bottom + 8) };
    }
    return { left: (room.w - WIDTH) / 2, top: Math.max(8, (room.h - height) / 2) };
  }
  const left = at.x + GAP + WIDTH < room.w - 8 ? at.x + GAP : Math.max(8, at.x - GAP - WIDTH);
  const top = at.y + GAP + height < room.h - 8 ? at.y + GAP : Math.max(8, at.y - GAP - height);
  return { left, top };
}

/**
 * Writing a note for the agent (brief 204): what it is about, the note — typed or said —, and Queue. Enter queues it, Shift+Enter
 * is a new line, Escape puts it away. Edited, the note is saved over itself and goes back into the queue; it can be deleted here.
 */
export function AnnotationComposer() {
  const composer = useAnnotate((s) => s.composer), tray = useAnnotate((s) => s.trayBox);
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(170);
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => { if (box.current) setHeight(box.current.offsetHeight); });
  // The note takes the keyboard when it opens — and again a moment later: the place it was opened in (the code editor going to
  // a line) may take the focus as it shows the target, and what is typed then must not land in the code.
  useEffect(() => {
    if (!composer) return;
    const take = (first: boolean) => {
      const el = field.current;
      if (!el || (!first && box.current?.contains(document.activeElement))) return;
      el.focus();
      if (first) el.setSelectionRange(el.value.length, el.value.length);
    };
    take(true);
    const timers = [150, 450].map((ms) => window.setTimeout(() => take(false), ms));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [composer?.id, composer?.target.label]);
  useEffect(() => setState(null), [composer?.id, composer?.target.label]);
  if (!composer) return null;
  const { close, setText } = useAnnotate.getState();
  const editing = !!composer.id;
  const text = composer.text;
  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const done = editing
      ? await dispatch({ type: 'annotation.edit', id: composer.id!, text, ...(composer.voice ? { voice: true } : {}) })
      : await dispatch({ type: 'annotation.add', text, place: composer.place, target: composer.target, ...(composer.voice ? { voice: true } : {}) });
    setBusy(false);
    if (done) close();
  };
  const remove = async () => {
    if (composer.id && (await dispatch({ type: 'annotation.remove', ids: [composer.id] }))) close();
  };
  const at = placeOf(composer.at, height, tray);
  return createPortal(
    <>
      {composer.at !== 'tray' && <span className="annotate-ui note-pin" style={{ left: composer.at.x, top: composer.at.y }} />}
      <div
        ref={box}
        className="annotate-ui note-composer"
        role="dialog"
        aria-label={editing ? 'Edit a note for the agent' : 'A note for the agent'}
        style={{ left: at.left, top: at.top, width: WIDTH }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') { e.preventDefault(); close(); }
        }}
      >
        <div className="note-composer-head">
          <span className="note-target" title={`${annotationPlaceName(composer.place)} › ${composer.target.label}`}>
            <TargetIcon kind={composer.target.kind} />
            <span>{composer.target.label}</span>
          </span>
          <span className="note-composer-where">{editing ? `Editing ${composer.id}` : annotationPlaceName(composer.place)}</span>
          <button className="note-icon-btn" title="Put it away (Esc)" onClick={close}><X size={14} /></button>
        </div>
        <textarea
          ref={field}
          className="note-field"
          dir="auto"
          rows={3}
          value={text}
          placeholder="What should the agent do here?"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); }
          }}
        />
        <div className="note-composer-foot">
          <NoteMic field={field} text={text} said={(said) => setText(said, true)} onState={setState} />
          <span className="note-hint">{state ?? (editing ? 'Saved, it goes back into the queue' : 'Enter to queue · Shift+Enter for a new line')}</span>
          {editing && <button className="note-icon-btn danger" title="Delete this note" onClick={() => void remove()}><Trash2 size={14} /></button>}
          <button className="note-send" disabled={!text.trim() || busy} onClick={() => void submit()}>
            {editing ? 'Save' : 'Queue'} <CornerDownLeft size={13} />
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
