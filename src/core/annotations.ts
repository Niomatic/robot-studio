import type { Project, Workspace } from './types';

/**
 * Notes the person writes for the AI agent (brief 204): written on what they are about — a part, a connection, a track, a line
 * of code, a page, the place itself — and kept in a queue. While any are queued, every answer an agent gets over MCP carries
 * them; the agent says which it took (by id), and those leave the queue. They are project data: they travel with the package,
 * and an agent that opens the project later finds what is still waiting.
 */

/** What a note is about; the ids are the project's own (designators, a net's id, a track's id, a board's id). */
export type AnnotationTargetKind = 'part' | 'assembly' | 'net' | 'copper' | 'sheet' | 'board' | 'code' | 'file' | 'motion' | 'place';

export interface AnnotationTarget {
  kind: AnnotationTargetKind;
  /** Parts, a sub-assembly, a net, tracks and vias, a motion — what the kind names; none for a page, a board, a file or a place. */
  ids?: string[];
  /** How a person reads it: "M3 · DS3218 digital servo", "Net I2C_SDA", "main.ino, line 42". */
  label: string;
  /** Where it was: the board and page of a schematic, the board of the PCB. */
  boardId?: string;
  sheetId?: string;
  /** A source file of a controller (kind code): the controller, the file, the line. A file of the package (kind file): its path. */
  partId?: string;
  path?: string;
  line?: number;
}

/**
 * queued — waiting for the agent (sentAt says when an answer first carried it); received — the agent took it; working — the agent
 * is at it; done — the agent finished it. Only queued notes are sent.
 */
export type AnnotationStatus = 'queued' | 'received' | 'working' | 'done';
export const ANNOTATION_STATUSES: AnnotationStatus[] = ['queued', 'received', 'working', 'done'];

export interface Annotation {
  /** AN1, AN2 …: never used twice in a project. */
  id: string;
  text: string;
  /** The place it was written in; where clicking it goes back to. */
  place: Workspace;
  target: AnnotationTarget;
  status: AnnotationStatus;
  createdAt: string;
  editedAt?: string;
  /** Spoken, not typed. */
  voice?: boolean;
  /** When an agent's answer first carried it. */
  sentAt?: string;
  /** When the agent last said where it stands with it, and what it said. */
  takenAt?: string;
  reply?: string;
}

export const MAX_ANNOTATION_TEXT = 4000;
export const MAX_ANNOTATIONS = 300;
/** How many queued notes one answer carries in full; the rest are counted, and list_annotations gives them. */
export const ANNOTATIONS_PER_ANSWER = 20;
const MAX_IDS = 60;

const KINDS: AnnotationTargetKind[] = ['part', 'assembly', 'net', 'copper', 'sheet', 'board', 'code', 'file', 'motion', 'place'];
const PLACES: Workspace[] = ['assembly', 'motion', 'controls', 'schematic', 'pcb', 'code', 'mechanical', 'project', 'build'];

const short = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** A target as it may be stored: checked, cut to size; throws on what cannot be a target at all. */
export function annotationTarget(raw: unknown): AnnotationTarget {
  if (!raw || typeof raw !== 'object') throw new Error('A note needs a target: what it is about (kind "place" for the place itself).');
  const given = raw as Record<string, unknown>;
  const kind = given.kind as AnnotationTargetKind;
  if (!KINDS.includes(kind)) throw new Error(`A note's target is one of: ${KINDS.join(', ')}.`);
  const ids = Array.isArray(given.ids) ? given.ids.filter((id): id is string => typeof id === 'string' && !!id.trim()).slice(0, MAX_IDS).map((id) => id.slice(0, 120)) : [];
  const line = typeof given.line === 'number' && Number.isInteger(given.line) && given.line > 0 ? given.line : undefined;
  const target: AnnotationTarget = { kind, label: short(given.label, 200) ?? kind };
  if (ids.length) target.ids = ids;
  for (const key of ['boardId', 'sheetId', 'partId'] as const) { const value = short(given[key], 120); if (value) target[key] = value; }
  const path = short(given.path, 400);
  if (path) target.path = path;
  if (line) target.line = line;
  return target;
}

/** The text of a note: what was written, trimmed; refused when empty or too long. */
export function annotationText(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) throw new Error('A note needs its text: what the agent is to do.');
  if (text.length > MAX_ANNOTATION_TEXT) throw new Error(`A note is at most ${MAX_ANNOTATION_TEXT} characters; this one has ${text.length}.`);
  return text;
}

/** The notes of a saved project, kept where they are whole; what is not one is left out. */
export function normalizeAnnotations(raw: unknown): Annotation[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Annotation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || seen.has(item.id)) continue;
    try {
      const text = annotationText(item.text);
      const note: Annotation = {
        id: item.id,
        text,
        place: PLACES.includes(item.place) ? item.place : 'assembly',
        target: annotationTarget(item.target),
        status: ANNOTATION_STATUSES.includes(item.status) ? item.status : 'queued',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date(0).toISOString(),
      };
      for (const key of ['editedAt', 'sentAt', 'takenAt'] as const) if (typeof item[key] === 'string') note[key] = item[key];
      const reply = short(item.reply, 1000);
      if (reply) note.reply = reply;
      if (item.voice === true) note.voice = true;
      seen.add(note.id);
      out.push(note);
    } catch {
      /* a note that is not whole is left out */
    }
  }
  return out.slice(-MAX_ANNOTATIONS);
}

/** The notes waiting for the agent, oldest first. */
export const queuedAnnotations = (project: Pick<Project, 'annotations'>): Annotation[] => (project.annotations ?? []).filter((note) => note.status === 'queued');

/** The next free id: AN followed by one more than the highest used. */
export function nextAnnotationId(notes: Annotation[]): string {
  const top = notes.reduce((max, note) => Math.max(max, Number(/^AN(\d+)$/.exec(note.id)?.[1] ?? 0)), 0);
  return `AN${top + 1}`;
}

const PLACE_NAMES: Record<Workspace, string> = { assembly: 'Robot', controls: 'Robot', motion: 'Motion', schematic: 'Schematic', pcb: 'PCB', code: 'Code', ai: 'AI', mechanical: 'Parts', project: 'Project', build: 'Build' };
export const annotationPlaceName = (place: Workspace): string => PLACE_NAMES[place] ?? place;

/** Where a note is, in words: "Robot › M3 · DS3218 digital servo". */
export const annotationWhere = (note: Pick<Annotation, 'place' | 'target'>): string => `${annotationPlaceName(note.place)} › ${note.target.label}`;

/**
 * A note as an agent is given it: what to do, about what, and the ids its tools take — and, given `context`
 * (core/annotationContext.ts, brief 209), the sentence that says it, the place, and the particulars of what was picked.
 */
export function annotationForAgent(note: Annotation, context?: Record<string, unknown>): Record<string, unknown> {
  const { label, ...ids } = note.target;
  return {
    id: note.id,
    text: note.text,
    about: `${annotationPlaceName(note.place)} › ${label}`,
    ...(context ?? {}),
    target: ids,
    status: note.status,
    written: note.createdAt,
    ...(note.editedAt ? { edited: note.editedAt } : {}),
    ...(note.voice ? { dictated: true } : {}),
    ...(note.reply ? { reply: note.reply } : {}),
  };
}

/** What every answer carries while notes are queued: all of them (up to a page), and what to do with them. */
export function annotationsForAnswer(project: Pick<Project, 'annotations'>, describe?: (note: Annotation) => Record<string, unknown>): Record<string, unknown> | null {
  const queued = queuedAnnotations(project);
  if (!queued.length) return null;
  const shown = queued.slice(0, ANNOTATIONS_PER_ANSWER);
  return {
    user_annotations: {
      what: queued.length === 1
        ? `The person left a note for you in the window, written on what it is about. Its summary says where it was written and what was picked, "picked" gives the particulars; treat it as an instruction from the person about that target (the ids are the project's own). Then call acknowledge_annotations with its id — "received" as you take it, "working" while you are at it, "done" with a short reply when finished — so it leaves the queue; until then every answer carries it.`
        : `The person left ${queued.length} notes for you in the window, each written on what it is about. Read every one — its summary says where it was written and what was picked, \"picked\" gives the particulars — and treat it as an instruction from the person about its target (the ids are the project's own). Then call acknowledge_annotations with their ids — "received" as you take them, "working" while you are at it, "done" with a short reply when finished — so they leave the queue; until then every answer carries them.`,
      queued: shown.map((note) => annotationForAgent(note, describe?.(note))),
      ...(queued.length > shown.length ? { more: queued.length - shown.length, rest: 'list_annotations gives the rest.' } : {}),
    },
  };
}
