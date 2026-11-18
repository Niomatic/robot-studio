/**
 * Notes on a schematic page (brief 166): text a person or an agent writes beside the circuit — "place C1 close to U1",
 * what a block does — with or without a frame. Drawing only: a note connects nothing. Kept on its page
 * (`SchematicSheet.notes`), in sheet units, its top-left corner at (x, y).
 */
export interface SchematicNote { id: string; x: number; y: number; text: string; frame?: true }

export const MAX_NOTES = 200;
export const MAX_NOTE_TEXT = 2000;
/** How a note is written: its font size, the distance of its lines, the width of a character, the frame's margin. */
export const NOTE = { size: 13, line: 18, charWidth: 7.8, pad: 8 };
const LIMIT = 1e5;

const round = (v: number) => Math.round(v * 10) / 10;

/** A note's text as it is kept: line breaks as \n, tabs as spaces, no other control characters, no trailing space. */
export function noteText(value: unknown): string {
  if (typeof value !== 'string') throw new Error('A note\'s text must be a string.');
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/[ \n]+$/, '');
  if (!text.trim()) throw new Error('A note needs some text.');
  if (text.length > MAX_NOTE_TEXT) throw new Error(`A note holds at most ${MAX_NOTE_TEXT} characters.`);
  return text;
}

/** A coordinate of a note, rounded to a tenth of a sheet unit. */
export function noteCoordinate(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > LIMIT) throw new Error(`A note's ${what} must be a finite number within ±${LIMIT}.`);
  return round(value);
}

/** The rectangle a note takes on the sheet, its frame included. */
export function noteBox(note: Pick<SchematicNote, 'x' | 'y' | 'text' | 'frame'>): { x0: number; y0: number; x1: number; y1: number } {
  const lines = note.text.split('\n');
  const width = Math.max(...lines.map((line) => line.length)) * NOTE.charWidth, height = lines.length * NOTE.line;
  const pad = note.frame ? NOTE.pad : 2;
  return { x0: note.x - pad, y0: note.y - pad, x1: note.x + width + pad, y1: note.y + height + pad };
}

/** A page's notes as a file holds them: checked, or an actionable error. */
export function normalizeNotes(raw: unknown, where: string): SchematicNote[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`The notes of ${where} must be a list.`);
  if (raw.length > MAX_NOTES) throw new Error(`A page holds at most ${MAX_NOTES} notes (${where}).`);
  const ids = new Set<string>();
  const notes = raw.map((item): SchematicNote => {
    const note = item as Partial<SchematicNote> | null;
    if (!note || typeof note.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(note.id)) throw new Error(`A note of ${where} needs an id of letters and digits.`);
    if (ids.has(note.id)) throw new Error(`Note ${note.id} is repeated on ${where}.`);
    ids.add(note.id);
    return { id: note.id, x: noteCoordinate(note.x, 'x'), y: noteCoordinate(note.y, 'y'), text: noteText(note.text), ...(note.frame === true ? { frame: true as const } : {}) };
  });
  return notes.length ? notes : undefined;
}
