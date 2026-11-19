import { useEffect } from 'react';
import type { Annotation } from '@core/annotations';
import { useApp } from '@/state/store';
import { AnnotateButton } from './AnnotateButton';
import { AnnotationComposer } from './AnnotationComposer';
import { AnnotationsDialog } from './AnnotationsDialog';
import { AnnotateHalo2D } from './AnnotateHalo2D';
import { useAnnotate } from './annotateStore';
import { sameTarget, targetNow } from './targets';

/** A click on a control (a button, a field, a tab) is the control's — it opens a note only when it also picked something. */
const CONTROL = 'button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="menuitem"], [contenteditable="true"]';
/** What a note is never written on: the notes' own pieces, dialogs and menus. */
const NOT_A_PLACE = '.annotate-ui, [role="dialog"], [role="menu"], .ctx-menu';
/** A press that moved this far is a drag — turning the view, moving a part — not a click. */
const CLICK_PX = 5;

/** What the agent said of a note, as the window tells it: the note taken, or done with its reply. */
function told(note: Annotation): string {
  if (note.status === 'done') return `The agent finished ${note.id}${note.reply ? `: ${note.reply}` : '.'}`;
  return `The agent took ${note.id} — "${note.text.length > 60 ? `${note.text.slice(0, 57)}…` : note.text}"`;
}

/**
 * The notes for the agent in this window (brief 204). While Annotate is on, a click in the place picks as it always does, and
 * a note opens beside it on what was picked. It draws the note being written and the full list; floats the button in a corner
 * of a place that has no bar of its own for it; and says when the agent takes a note or finishes one.
 */
export function AnnotateLayer() {
  const mode = useAnnotate((s) => s.mode), hosts = useAnnotate((s) => s.hosts);
  const home = useApp((s) => s.home), settings = useApp((s) => s.settingsPage !== null), workspace = useApp((s) => s.workspace);

  // A note nobody started writing stays with the place it was opened in.
  useEffect(() => { const composer = useAnnotate.getState().composer; if (composer && !composer.text.trim() && composer.at !== 'tray') useAnnotate.getState().close(); }, [workspace]);

  // Home and Settings have nothing to write a note on.
  useEffect(() => { if (home || settings) useAnnotate.getState().setMode(false); }, [home, settings]);

  // The cursor says that a click writes a note.
  useEffect(() => {
    document.documentElement.classList.toggle('annotating', mode);
    return () => document.documentElement.classList.remove('annotating');
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    let down: { x: number; y: number; el: Element; before: ReturnType<typeof targetNow> } | null = null;
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      down = el && e.button === 0 && el.closest('.stage .workspace') && !el.closest(NOT_A_PLACE)
        ? { x: e.clientX, y: e.clientY, el, before: targetNow(useApp.getState().workspace) }
        : null;
    };
    const onUp = (e: PointerEvent) => {
      const press = down;
      down = null;
      if (!press || e.button !== 0 || Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_PX) return;
      // A note being written keeps what it is about; a click elsewhere does what it always does.
      if (useAnnotate.getState().composer?.text.trim()) return;
      // A moment later: the place has picked by then, whichever way it picks (on press, on release, on click).
      window.setTimeout(() => {
        const place = useApp.getState().workspace;
        const target = targetNow(place);
        if (press.el.closest(CONTROL) && sameTarget(press.before, target)) return;
        useAnnotate.getState().open({ place, target, text: '', at: { x: e.clientX, y: e.clientY } });
      }, 60);
    };
    // Escape closes the open queue, then ends the mode — when no note is open (an open note takes its own Escape).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || useAnnotate.getState().composer || useAnnotate.getState().dialog) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      e.stopImmediatePropagation();
      const state = useAnnotate.getState();
      if (state.trayOpen) state.setTrayOpen(false);
      else state.setMode(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('keydown', onKey, true); };
  }, [mode]);

  // What the agent did with a note reaches the person: the moment it took one, and when it finished one.
  useEffect(() => useApp.subscribe((state, before) => {
    const now = state.project?.annotations, was = before.project?.annotations;
    if (!now || now === was || state.project?.id !== before.project?.id) return;
    const old = new Map((was ?? []).map((note) => [note.id, note]));
    for (const note of now) {
      const prev = old.get(note.id);
      if (prev && prev.status !== note.status && note.status !== 'queued' && (note.status === 'done' || prev.status === 'queued')) state.toast('agent', told(note));
    }
  }), []);

  return (
    <>
      {/* A place with no bar of its own for the button gets it in its corner. */}
      {/* Control mode shows the robot and little else (brief 139): no corner button there. */}
      {hosts === 0 && !home && !settings && workspace !== 'controls' && <AnnotateButton floating />}
      {/* What a click would pick in a flat place, lit; and what an open note is about (brief 209). The 3D views light theirs in their scene. */}
      <AnnotateHalo2D />
      <AnnotationComposer />
      <AnnotationsDialog />
    </>
  );
}
