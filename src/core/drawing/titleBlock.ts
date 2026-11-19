import type { Projection, Vec2 } from '../types';
import { SHEET, type Paper } from './layout';
import { fitText, wrapText } from './text';
import type { Mark } from './types';

/** The frame of the sheet, its title block (after ISO 7200) and the notes beside it. */

/** What the title block says, each already in words. */
export interface TitleFields {
  title: string;
  number: string;
  revision: string;
  material: string;
  process: string;
  tolerance: string;
  surface: string;
  mass: string;
  quantity: string;
  project: string;
  scale: string;
  date: string;
  /** Who drew it (brief 211). */
  drawn: string;
}

const LABEL = 1.7;
const VALUE = 3;
const ROW = SHEET.title.height / 3;

const box = (x: number, y: number, w: number, h: number, stroke: 'frame' | 'thin'): Mark => ({ kind: 'poly', points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], stroke });

/** A cell of the title block: its name small in the corner, its value below. Returns the marks. */
function cell(x: number, y: number, w: number, label: string, value: string, big = false): Mark[] {
  const size = big ? 4.2 : VALUE;
  return [
    box(x, y, w, ROW, 'thin'),
    { kind: 'text', at: [x + 1.5, y + ROW - 3], text: label.toUpperCase(), size: LABEL },
    { kind: 'text', at: [x + 1.5, y + 2.6], text: fitText(value, w - 3, size, big), size, ...(big ? { bold: true } : {}) },
  ];
}

/**
 * The symbol of the projection method: a cone frustum seen from the side and along its
 * axis. In first-angle the end view stands on the far side from where it is seen (the
 * circles to the right of the frustum), in third-angle on the near side (to its left).
 */
function projectionSymbol(c: Vec2, projection: Projection): Mark[] {
  const [side, end] = projection === 'first' ? [c[0] - 4.5, c[0] + 4.5] : [c[0] + 4.5, c[0] - 4.5];
  const [small, large] = [1.3, 2.6];
  return [
    { kind: 'poly', points: [[side - 3, c[1] - small], [side + 3, c[1] - large], [side + 3, c[1] + large], [side - 3, c[1] + small], [side - 3, c[1] - small]], stroke: 'thin' },
    { kind: 'line', a: [side - 4.2, c[1]], b: [side + 4.2, c[1]], stroke: 'centre' },
    { kind: 'arc', c: [end, c[1]], r: small, from: 0, to: 360, stroke: 'thin' },
    { kind: 'arc', c: [end, c[1]], r: large, from: 0, to: 360, stroke: 'thin' },
    { kind: 'line', a: [end - 3.6, c[1]], b: [end + 3.6, c[1]], stroke: 'centre' },
    { kind: 'line', a: [end, c[1] - 3.6], b: [end, c[1] + 3.6], stroke: 'centre' },
  ];
}

export function titleBlock(f: TitleFields, projection: Projection, paper: Paper = SHEET): Mark[] {
  const { x, y, width, height } = paper.title;
  const rows: [string, string, number, boolean?][][] = [
    [['Project', f.project, 40], ['Drawn by', f.drawn, 26], ['Scale', f.scale, 20], ['Projection', '', 30], ['Units', 'mm', 14], ['Date', f.date, 24], ['Sheet', `${paper.name} · 1 / 1`, 26]],
    [['Material', f.material, 36], ['Process', f.process, 30], ['General tolerance', f.tolerance, 34], ['Surface', f.surface, 34], ['Mass', f.mass, 26], ['In the robot', f.quantity, 20]],
    [['Title', f.title, 95, true], ['Drawing number', f.number, 65], ['Revision', f.revision, 20]],
  ];
  const marks: Mark[] = [];
  for (const [r, cells] of rows.entries()) {
    let cx = x;
    for (const [label, value, w, big] of cells) {
      marks.push(...cell(cx, y + r * ROW, w, label, value, big));
      if (label === 'Projection') marks.push(...projectionSymbol([cx + w / 2, y + r * ROW + 4.8], projection));
      cx += w;
    }
  }
  return [...marks, box(x, y, width, height, 'frame')];
}

export const frame = (paper: Paper = SHEET): Mark[] => [box(paper.frame.x0, paper.frame.y0, paper.frame.x1 - paper.frame.x0, paper.frame.y1 - paper.frame.y0, 'frame')];

/**
 * A numbered list under a heading — the notes, or the steps of how the part is made — each line broken to the
 * width of its place (`x0` … `x1` of the notes' room). What does not fit is left out and said so in the last line.
 */
export function notes(lines: string[], heading = 'NOTES', x0: number = SHEET.notes.x0, x1: number = SHEET.notes.x1, paper: Paper = SHEET): Mark[] {
  const NOTES = paper.notes;
  const size = 2.3;
  const step = 3.3;
  const marks: Mark[] = [{ kind: 'text', at: [x0, NOTES.y1 - 2.5], text: heading, size: 2.5, bold: true }];
  const room = Math.floor((NOTES.y1 - 4 - NOTES.y0) / step);
  const broken = lines.flatMap((line, i) => wrapText(line, (x1 - x0 - 6) * 0.92, size).map((text, k) => ({ text, lead: k === 0 ? `${i + 1}.` : '' })));
  const shown = broken.length > room ? [...broken.slice(0, room - 1), { text: '… more in the data of this drawing (get_drawing).', lead: '' }] : broken;
  for (const [i, line] of shown.entries()) {
    const y = NOTES.y1 - 6.5 - i * step;
    if (line.lead) marks.push({ kind: 'text', at: [x0, y], text: line.lead, size });
    marks.push({ kind: 'text', at: [x0 + 5, y], text: line.text, size });
  }
  return marks;
}
