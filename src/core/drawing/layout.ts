import type { Projection, Vec2 } from '../types';
import type { ViewId } from './views';

/**
 * Where everything stands on the sheet: an A3 sheet lying on its long side, the views on
 * the left in the arrangement the projection method prescribes, at the largest standard
 * scale that fits; the isometric view, the hole table, the notes and the title block in
 * fixed places. Sheet coordinates: mm from the bottom-left corner, +y up.
 */

export const SHEET = { name: 'A3', width: 420, height: 297 } as const;
/** The frame: 20 mm at the filing edge, 10 mm elsewhere (ISO 5457). */
export const FRAME = { x0: 20, y0: 10, x1: 410, y1: 287 } as const;
export const TITLE = { x: 230, y: 10, width: 180, height: 39 } as const;
/** Where the views go, and what else has a place. */
export const VIEWS = { x0: 24, y0: 53, x1: 296, y1: 283 } as const;
/** The column on the right: the hole table stands on its foot and takes what it needs, up to `most`; the isometric view has the rest. */
export const COLUMN = { x0: 302, y0: 53, x1: 406, y1: 283, most: 150 } as const;
export const NOTES = { x0: 24, y0: 12, x1: 226, y1: 47 } as const;

/** ISO 5455, largest first. */
const SCALES = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];

/** Room for a dimension beside or below a view, and the gap between two views (it holds a dimension and a title). */
const PAD = 16;
const GAP = 24;

export const scaleName = (scale: number): string => (scale >= 1 ? `${scale}:1` : `1:${Math.round(1 / scale)}`);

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
 * for it there at this scale, in line with it otherwise.
 */
export function layoutViews([U, V, W]: [number, number, number], projection: Projection): Layout {
  const room: Vec2 = [VIEWS.x1 - VIEWS.x0 - PAD, VIEWS.y1 - VIEWS.y0 - PAD];
  for (const scale of SCALES) {
    const [u, v, w] = [U * scale, V * scale, W * scale];
    const beside = u + GAP + Math.max(w, u) <= room[0] && v + GAP + w <= room[1];
    const inLine = u + GAP + w <= room[0] && v + 2 * (GAP + w) <= room[1];
    if (!beside && !inLine && scale !== SCALES[SCALES.length - 1]) continue;
    const x = VIEWS.x0 + PAD;
    const x2 = x + u + GAP;
    // Rows from the top of the zone down; third-angle turns their order round.
    const heights = beside ? [v, w] : [v, w, w];
    const rows = projection === 'first' ? heights : [...heights].reverse();
    let top = VIEWS.y1 - 6;
    const ys = rows.map((h) => {
      const y = top - h;
      top = y - GAP;
      return y;
    });
    const [main, plan, section] = projection === 'first' ? ys : [ys[ys.length - 1], ys[ys.length - 2], ys[0]];
    return { scale, at: { main: [x, main], side: [x2, main], plan: [x, plan], section: beside ? [x2, plan] : [x, section] } };
  }
  throw new Error('unreachable: the smallest scale is always taken');
}
