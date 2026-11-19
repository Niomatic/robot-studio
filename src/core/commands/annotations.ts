import { ANNOTATION_STATUSES, MAX_ANNOTATIONS, annotationTarget, annotationText, nextAnnotationId, type Annotation, type AnnotationStatus, type AnnotationTarget } from '../annotations';
import type { Project, Workspace } from '../types';

/**
 * Commands on the notes for the agent (brief 204). A note is a message, not a design: the store keeps these out of every
 * place's Undo (ProjectStore.dispatch), so a note never comes back or goes away with a change of the robot.
 */
export type AnnotationCommand =
  | { type: 'annotation.add'; text: string; place: Workspace; target: AnnotationTarget; voice?: boolean }
  | { type: 'annotation.edit'; id: string; text?: string; target?: AnnotationTarget; voice?: boolean }
  | { type: 'annotation.remove'; ids: string[] }
  /** The agent says where it stands with notes: taken, at it, done — with a short reply. */
  | { type: 'annotation.take'; ids: string[]; status: Exclude<AnnotationStatus, 'queued'>; reply?: string }
  /** An agent's answer carried these notes: they have been sent. */
  | { type: 'annotation.sent'; ids: string[] };

const PLACES: Workspace[] = ['assembly', 'motion', 'controls', 'schematic', 'pcb', 'code', 'mechanical', 'project', 'build'];

export const isAnnotationCommand = (cmd: { type: string }): cmd is AnnotationCommand => cmd.type.startsWith('annotation.');

function found(p: Project, ids: unknown): Annotation[] {
  if (!Array.isArray(ids) || !ids.length) throw new Error('Name the notes by their ids (AN1, AN2 …).');
  const notes = p.annotations ?? [];
  const missing = ids.filter((id) => !notes.some((note) => note.id === id));
  if (missing.length) throw new Error(`There is no note ${missing.join(', ')}. Notes: ${notes.map((note) => note.id).join(', ') || 'none'}.`);
  return notes.filter((note) => ids.includes(note.id));
}

export function applyAnnotationCommand(p: Project, cmd: AnnotationCommand): Record<string, unknown> {
  const now = new Date().toISOString();
  switch (cmd.type) {
    case 'annotation.add': {
      const notes = p.annotations ?? [];
      if (notes.length >= MAX_ANNOTATIONS) throw new Error(`A project keeps at most ${MAX_ANNOTATIONS} notes. Delete some that are done first.`);
      const note: Annotation = {
        id: nextAnnotationId(notes),
        text: annotationText(cmd.text),
        place: PLACES.includes(cmd.place) ? (cmd.place === 'controls' ? 'assembly' : cmd.place) : 'assembly',
        target: annotationTarget(cmd.target),
        status: 'queued',
        createdAt: now,
        ...(cmd.voice ? { voice: true } : {}),
      };
      p.annotations = [...notes, note];
      return { id: note.id, queued: p.annotations.filter((n) => n.status === 'queued').length };
    }
    case 'annotation.edit': {
      const [note] = found(p, [cmd.id]);
      const next: Annotation = { ...note, editedAt: now };
      if (cmd.text !== undefined) next.text = annotationText(cmd.text);
      if (cmd.target !== undefined) next.target = annotationTarget(cmd.target);
      if (cmd.voice) next.voice = true;
      // Changed, it is a new instruction: back in the queue, to be sent again.
      if (next.text !== note.text || cmd.target !== undefined) {
        next.status = 'queued';
        delete next.sentAt; delete next.takenAt; delete next.reply;
      }
      p.annotations = (p.annotations ?? []).map((item) => (item.id === note.id ? next : item));
      return { id: note.id, status: next.status };
    }
    case 'annotation.remove': {
      const gone = new Set(found(p, cmd.ids).map((note) => note.id));
      p.annotations = (p.annotations ?? []).filter((note) => !gone.has(note.id));
      if (!p.annotations.length) delete p.annotations;
      return { removed: gone.size };
    }
    case 'annotation.take': {
      if (!ANNOTATION_STATUSES.includes(cmd.status) || (cmd.status as AnnotationStatus) === 'queued') throw new Error('status is "received" (you took the notes), "working" (you are at them) or "done" (you finished them).');
      const taken = new Set(found(p, cmd.ids).map((note) => note.id));
      const reply = typeof cmd.reply === 'string' ? cmd.reply.trim().slice(0, 1000) : '';
      p.annotations = (p.annotations ?? []).map((note) => (taken.has(note.id) ? { ...note, status: cmd.status, takenAt: now, ...(reply ? { reply } : {}) } : note));
      return { [cmd.status]: [...taken], queued: p.annotations.filter((note) => note.status === 'queued').map((note) => note.id) };
    }
    case 'annotation.sent': {
      const ids = new Set(cmd.ids);
      p.annotations = (p.annotations ?? []).map((note) => (ids.has(note.id) && !note.sentAt ? { ...note, sentAt: now } : note));
      return { sent: ids.size };
    }
  }
}
