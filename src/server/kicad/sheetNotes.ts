import { createHash } from 'node:crypto';
import { SCH } from '@core/schematic';
import { NOTE, noteBox, type SchematicNote } from '@core/schematicNotes';
import { arrowHead, type SheetShape } from '@core/schematicShapes';
import type { SchematicTitleBlock } from '@core/schematicFrame';
import type { Vec2 } from '@core/types';

const MM = 2.54 / SCH.grid;
const mm = (value: number) => Math.round(value * 1000) / 1000;

/** A UUID that stays the same for the same item, so a KiCad diff of two exports shows what changed. */
function uuidOf(key: string): string {
  const hex = createHash('sha1').update(`robot-studio-note:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${(8 | parseInt(hex[16], 16) & 3).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const quoted = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

export interface PageItems { texts: unknown[]; rectangles: unknown[]; polylines: unknown[]; titleBlock?: unknown }
type Parsed = { texts?: unknown[]; rectangles?: unknown[]; polylines?: unknown[]; titleBlock?: unknown };

/**
 * What a page draws beside the circuit (brief 166) as KiCad schematic items: each note a text, top-left justified where the
 * sheet writes it, with a rectangle round it when it has a frame; each line and arrow a polyline (an arrow's head another),
 * each rectangle a rectangle, dashed where the sheet dashes them; and the page's title block. `toKicad` places a point of the
 * sheet on the KiCad page (mm). Written as KiCad text and parsed by the pinned EDA core's own reader, so the result is the
 * same kind of object as the rest of the page.
 */
export function pageItems(parse: (text: string) => Parsed[], page: { notes?: readonly SchematicNote[]; shapes?: readonly SheetShape[]; title?: { title: string; date?: string; page?: string; block?: SchematicTitleBlock } }, key: string, toKicad: (x: number, y: number) => [number, number]): PageItems {
  const notes = page.notes ?? [], shapes = page.shapes ?? [];
  const size = mm(NOTE.size * MM);
  const stroke = (dashed?: boolean) => `(stroke (width 0) (type ${dashed ? 'dash' : 'default'}))`;
  const at = ([x, y]: Vec2) => { const [kx, ky] = toKicad(x, y); return `(xy ${mm(kx)} ${mm(ky)})`; };
  const items = notes.map((note) => {
    const [x, y] = toKicad(note.x, note.y);
    const text = `(text ${quoted(note.text)} (exclude_from_sim no) (at ${mm(x)} ${mm(y)} 0) (effects (font (size ${size} ${size})) (justify left top)) (uuid "${uuidOf(`${key}/${note.id}`)}"))`;
    if (!note.frame) return text;
    const box = noteBox(note), [x0, y0] = toKicad(box.x0, box.y0), [x1, y1] = toKicad(box.x1, box.y1);
    return `${text} (rectangle (start ${mm(x0)} ${mm(y0)}) (end ${mm(x1)} ${mm(y1)}) ${stroke()} (fill (type none)) (uuid "${uuidOf(`${key}/${note.id}/frame`)}"))`;
  });
  for (const shape of shapes) {
    const id = uuidOf(`${key}/${shape.id}`);
    if (shape.kind === 'rect') {
      const [x0, y0] = toKicad(Math.min(shape.from[0], shape.to[0]), Math.min(shape.from[1], shape.to[1])), [x1, y1] = toKicad(Math.max(shape.from[0], shape.to[0]), Math.max(shape.from[1], shape.to[1]));
      items.push(`(rectangle (start ${mm(x0)} ${mm(y0)}) (end ${mm(x1)} ${mm(y1)}) ${stroke(shape.dashed)} (fill (type none)) (uuid "${id}"))`);
      continue;
    }
    items.push(`(polyline (pts ${at(shape.from)} ${at(shape.to)}) ${stroke(shape.dashed)} (uuid "${id}"))`);
    if (shape.kind === 'arrow') {
      const [left, right] = arrowHead(shape.from, shape.to);
      items.push(`(polyline (pts ${at(left)} ${at(shape.to)} ${at(right)}) ${stroke()} (uuid "${uuidOf(`${key}/${shape.id}/head`)}"))`);
    }
  }
  const title = page.title && `(title_block (title ${quoted(page.title.title)})${page.title.date ? ` (date ${quoted(page.title.date)})` : ''}${page.title.block?.revision ? ` (rev ${quoted(page.title.block.revision)})` : ''}${page.title.block?.company ? ` (company ${quoted(page.title.block.company)})` : ''}${page.title.page ? ` (comment 1 ${quoted(page.title.page)})` : ''}${page.title.block?.drawnBy ? ` (comment 2 ${quoted(`Drawn by ${page.title.block.drawnBy}`)})` : ''})`;
  if (!items.length && !title) return { texts: [], rectangles: [], polylines: [] };
  const parsed = parse(`(kicad_sch (version 20250114) (generator "robot-studio") ${title ?? ''} ${items.join(' ')})`)[0];
  if (!parsed || (parsed.texts?.length ?? 0) !== notes.length) throw new Error('The EDA core could not read what a schematic page draws back; nothing was exported.');
  return { texts: parsed.texts ?? [], rectangles: parsed.rectangles ?? [], polylines: parsed.polylines ?? [], ...(title ? { titleBlock: parsed.titleBlock } : {}) };
}
