import type { Projection, Vec2 } from '../types';
import type { ViewId } from './views';

/**
 * Where everything stands on the sheet: a sheet of an ISO 216 size lying on its long side, the views on the left in
 * the arrangement the projection method prescribes, at the largest standard scale that fits; the isometric view, the
 * hole table, the notes and the title block in fixed places. Sheet coordinates: mm from the bottom-left corner, +y up.
 */

export type PaperName = 'A4' | 'A3' | 'A2' | 'A1';
export const PAPER_NAMES: PaperName[] = ['A4', 'A3', 'A2', 'A1'];

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One size of paper and the places on it. */
export interface Paper {
  name: PaperName;
  width: number;
  height: number;
  /** The frame: 20 mm at the filing edge, 10 mm elsewhere (ISO 5457). */
  frame: Box;
  /** The title block: 180 mm wide in the bottom-right corner (ISO 7200). */
  title: { x: number; y: number; width: number; height: number };
  /** Where the views go. */
  views: Box;
  /** The column on the right: the hole table stands on its foot and takes what it needs, up to `most`; the isometric view has the rest. */
  column: Box & { most: number };
  /** The notes, beside the title block. */
  notes: Box;
}

const SIZES: Record<PaperName, [number, number]> = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] };

export function paperOf(name: PaperName = 'A3'): Paper {
  const [width, height] = SIZES[name];
  const titleX = width - 10 - 180;
  return {
    name,
    width,
    height,
    frame: { x0: 20, y0: 10, x1: width - 10, y1: height - 10 },
    title: { x: titleX, y: 10, width: 180, height: 39 },
    views: { x0: 24, y0: 53, x1: width - 124, y1: height - 14 },
    column: { x0: width - 118, y0: 53, x1: width - 14, y1: height - 14, most: Math.min(150, height - 100) },
    notes: { x0: 24, y0: 12, x1: titleX - 4, y1: 47 },
  };
}

/** The A3 sheet, the default. */
export const SHEET = paperOf('A3');

/** ISO 5455, largest first. */
export const SCALES = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];

/** Room for the dimensions beside or below a view (ordinates stand there), and the gap between two views. */
const PAD = 20;
const GAP = 28;

export const scaleName = (scale: number): string => (scale >= 1 ? `${scale}:1` : `1:${Math.round(1 / scale)}`);

/** A scale as people write it ("1:2", "2:1") back to its number; null for one that is not of ISO 5455. */
export function scaleOf(text: string): number | null {
  const m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(text);
  if (!m) return null;
  const value = Number(m[1]) / Number(m[2]);
  return SCALES.find((s) => Math.abs(s - value) < 1e-9) ?? null;
}

export interface Layout {
  scale: number;
  /** The lower-left corner of each view on the sheet. */
  at: Record<Exclude<ViewId, 'iso'>, Vec2>;
}

/**
 * `size` is the part along the main view's right, up and toward-the-viewer directions.
 * The main view is U × V, the plan and the section U × W, the side view W × V. Plan and
 * section go under the main view in first-angle projection and over it in third-angle;
 * the side view stands to its right. The section sits beside the plan when there is room
 * for it there at this scale, in line with it otherwise. `fixed` is a scale asked for: it
 * is taken whether the views fit or not.
 */
export function layoutViews([U, V, W]: [number, number, number], projection: Projection, paper: Paper = SHEET, fixed?: number): Layout {
  const zone = paper.views;
  const room: Vec2 = [zone.x1 - zone.x0 - PAD, zone.y1 - zone.y0 - PAD];
  const scales = fixed ? [fixed] : SCALES;
  for (const scale of scales) {
    const [u, v, w] = [U * scale, V * scale, W * scale];
    const beside = u + GAP + Math.max(w, u) <= room[0] && v + GAP + w <= room[1];
    const inLine = u + GAP + w <= room[0] && v + 2 * (GAP + w) <= room[1];
    if (!beside && !inLine && scale !== scales[scales.length - 1]) continue;
    const x = zone.x0 + PAD;
    const x2 = x + u + GAP;
    // Rows from the top of the zone down; third-angle turns their order round.
    const heights = beside || fixed ? [v, w] : [v, w, w];
    const rows = projection === 'first' ? heights : [...heights].reverse();
    let top = zone.y1 - 6;
    const ys = rows.map((h) => {
      const y = top - h;
      top = y - GAP;
      return y;
    });
    const [main, plan, section] = projection === 'first' ? ys : [ys[ys.length - 1], ys[ys.length - 2], ys[0]];
    const sideBySide = beside || fixed;
    return { scale, at: { main: [x, main], side: [x2, main], plan: [x, plan], section: sideBySide ? [x2, plan] : [x, section] } };
  }
  throw new Error('unreachable: the smallest scale is always taken');
}
