import { createHash } from 'node:crypto';
import { SCH } from '@core/schematic';
import { NOTE, noteBox, type SchematicNote } from '@core/schematicNotes';

const MM = 2.54 / SCH.grid;
const mm = (value: number) => Math.round(value * 1000) / 1000;

/** A UUID that stays the same for the same note, so a KiCad diff of two exports shows what changed. */
function uuidOf(key: string): string {
  const hex = createHash('sha1').update(`robot-studio-note:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${(8 | parseInt(hex[16], 16) & 3).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const quoted = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

/**
 * A page's notes (brief 166) as KiCad schematic items: each a text, top-left justified where the sheet writes it, and a
 * rectangle round it when it has a frame. `toKicad` places a point of the sheet on the KiCad page (mm). Written as KiCad
 * text and parsed by the pinned EDA core's own reader, so the result is the same kind of object as the rest of the page.
 */
export function noteItems(parse: (text: string) => { texts?: unknown[]; rectangles?: unknown[] }[], notes: readonly SchematicNote[], page: string, toKicad: (x: number, y: number) => [number, number]): { texts: unknown[]; rectangles: unknown[] } {
  if (!notes.length) return { texts: [], rectangles: [] };
  const size = mm(NOTE.size * MM);
  const items = notes.map((note) => {
    const [x, y] = toKicad(note.x, note.y);
    const text = `(text ${quoted(note.text)} (exclude_from_sim no) (at ${mm(x)} ${mm(y)} 0) (effects (font (size ${size} ${size})) (justify left top)) (uuid "${uuidOf(`${page}/${note.id}`)}"))`;
    if (!note.frame) return text;
    const box = noteBox(note), [x0, y0] = toKicad(box.x0, box.y0), [x1, y1] = toKicad(box.x1, box.y1);
    return `${text} (rectangle (start ${mm(x0)} ${mm(y0)}) (end ${mm(x1)} ${mm(y1)}) (stroke (width 0) (type default)) (fill (type none)) (uuid "${uuidOf(`${page}/${note.id}/frame`)}"))`;
  });
  const parsed = parse(`(kicad_sch (version 20250114) (generator "robot-studio") ${items.join(' ')})`)[0];
  if (parsed?.texts?.length !== notes.length) throw new Error('The EDA core could not read the notes of a schematic page back; nothing was exported.');
  return { texts: parsed.texts, rectangles: parsed.rectangles ?? [] };
}
