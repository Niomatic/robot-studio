import type { AutoAnnotation } from '@core/drawing/annotate';
import { drawItems } from '@core/drawing/items';
import { cross, place, type Placed } from '@core/drawing/placed';
import { FLAT_VIEWS, type DrawingItem, type FlatView } from '@core/drawing/setup';
import type { DrawingData, PlacedView, ViewCurves } from '@core/drawing/sheet';
import { nearestCircle, nearestLine, nearestSnap, snapPoints, type SnapPoint } from '@core/drawing/snap';
import type { Curve2, Mark } from '@core/drawing/types';
import type { Vec2 } from '@core/types';

/**
 * The drawing editor's own model (brief 211), pure: the sheet's marks by what they belong to, which view a point of
 * the sheet is on and what of it is under the pointer, and what a tool makes of the clicks it was given. Everything
 * the window sends is a command the server checks again.
 */

export type Tool = 'select' | 'dimension' | 'angle' | 'note' | 'leader' | 'centre' | 'line' | 'rect' | 'circle';

export interface Drawn {
  data: DrawingData;
  /** The sheet's size, mm. */
  width: number;
  height: number;
  marks: Mark[];
  curves: ViewCurves;
}

/** Marks by owner, in the order they were drawn: one group a thing that is picked as one. */
export function groupMarks(marks: Mark[]): Map<string, Mark[]> {
  const groups = new Map<string, Mark[]>();
  for (const m of marks) {
    const owner = m.owner ?? 'sheet';
    let list = groups.get(owner);
    if (!list) groups.set(owner, (list = []));
    list.push(m);
  }
  return groups;
}

/** A view of the data as the core places views: what drawing an item on it needs. */
export function placedOf(v: PlacedView, curves: ViewCurves): Placed {
  const c = curves[v.id as FlatView] ?? { visible: [], hidden: [] };
  const out = cross(v.right, v.up);
  return place(v.id, { id: v.id, out, right: v.right, hidden: true }, { id: v.id, visible: c.visible, hidden: c.hidden, ...(c.cut ? { cut: c.cut } : {}) }, v.corner, v.size, v.at, v.factor);
}

export interface ViewHit {
  view: PlacedView;
  /** The point in the view's own plane. */
  p: Vec2;
}

/** The flat view a point of the sheet is on, within `margin` mm round it. */
export function viewAt(data: DrawingData, s: Vec2, margin = 6): ViewHit | null {
  let best: ViewHit | null = null;
  let d = Infinity;
  for (const v of data.views) {
    if (!(FLAT_VIEWS as readonly string[]).includes(v.id)) continue;
    const [x0, y0, x1, y1] = [v.at[0], v.at[1], v.at[0] + v.size[0] * v.factor, v.at[1] + v.size[1] * v.factor];
    const out = Math.max(x0 - s[0], 0, s[0] - x1) + Math.max(y0 - s[1], 0, s[1] - y1);
    if (out <= margin && out < d) [best, d] = [{ view: v, p: [v.corner[0] + (s[0] - v.at[0]) / v.factor, v.corner[1] + (s[1] - v.at[1]) / v.factor] }, out];
  }
  return best;
}

export const toSheet = (v: PlacedView, p: Vec2): Vec2 => [v.at[0] + (p[0] - v.corner[0]) * v.factor, v.at[1] + (p[1] - v.corner[1]) * v.factor];

/** Everything a view shows, and the points a dimension snaps to there — worked out once a drawing. */
export function snapsOf(curves: ViewCurves): Partial<Record<FlatView, { curves: Curve2[]; points: SnapPoint[] }>> {
  return Object.fromEntries(
    Object.entries(curves).map(([id, c]) => {
      const all = [...c!.visible, ...c!.hidden, ...(c!.cut ?? []).flat()];
      return [id, { curves: all, points: snapPoints(all) }];
    }),
  );
}

/** What is under the pointer on a view, for a tool: a point it snaps to, else a circle, else a line. `tol` is view mm. */
export type Pick =
  | { kind: 'point'; view: FlatView; p: Vec2; snap: SnapPoint['kind'] }
  | { kind: 'circle'; view: FlatView; c: Vec2; r: number; full: boolean }
  | { kind: 'line'; view: FlatView; a: Vec2; b: Vec2 };

export function pickAt(hit: ViewHit, snaps: ReturnType<typeof snapsOf>, tol: number, prefer: 'point' | 'circle' = 'point'): Pick | null {
  const id = hit.view.id as FlatView;
  const s = snaps[id];
  if (!s) return null;
  const p = hit.p;
  const point = nearestSnap(p, s.points, tol);
  const circle = nearestCircle(p, s.curves, tol);
  const asCircle = circle && { kind: 'circle' as const, view: id, c: circle.c, r: circle.r, full: circle.to - circle.from >= 359.99 };
  if (prefer === 'circle' && asCircle) return asCircle;
  const line = nearestLine(p, s.curves, tol);
  // Whatever is nearest the pointer — a point a little before a rim or a line, so that a corner is easy to take.
  const dp = point ? Math.hypot(point.p[0] - p[0], point.p[1] - p[1]) - tol * 0.35 : Infinity;
  const dc = circle ? Math.abs(Math.hypot(p[0] - circle.c[0], p[1] - circle.c[1]) - circle.r) : Infinity;
  const dl = line ? distanceToLine(p, line.a, line.b) : Infinity;
  const best = Math.min(dp, dc, dl);
  if (best === Infinity) return null;
  if (best === dp) return { kind: 'point', view: id, p: point!.p, snap: point!.kind };
  if (best === dc) return asCircle;
  return { kind: 'line', view: id, a: line!.a, b: line!.b };
}

function distanceToLine(p: Vec2, a: Vec2, b: Vec2): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Along which way a distance between two points is measured, by where the pointer pulls it: beside them → up, above or below → across, between → as the crow flies. */
export function alongFor(a: Vec2, b: Vec2, pointer: Vec2): 'x' | 'y' | 'aligned' {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const outX = pointer[0] < x0 || pointer[0] > x1;
  const outY = pointer[1] < y0 || pointer[1] > y1;
  if (outY && !outX) return 'x';
  if (outX && !outY) return 'y';
  if (Math.abs(a[0] - b[0]) < 1e-6) return 'y';
  if (Math.abs(a[1] - b[1]) < 1e-6) return 'x';
  return outX && outY ? (Math.abs(pointer[1] - (y0 + y1) / 2) > Math.abs(pointer[0] - (x0 + x1) / 2) ? 'x' : 'y') : 'aligned';
}

/** How far a distance's line stands from `a`, paper mm, for the pointer at `pointer` (sheet mm). */
export function offsetFor(view: PlacedView, a: Vec2, b: Vec2, along: 'x' | 'y' | 'aligned', pointer: Vec2): number {
  const [sa, sb] = [toSheet(view, a), toSheet(view, b)];
  if (along === 'x') return pointer[1] - sa[1];
  if (along === 'y') return pointer[0] - sa[0];
  const [dx, dy] = [sb[0] - sa[0], sb[1] - sa[1]];
  const k = Math.hypot(dx, dy) || 1;
  return ((pointer[0] - sa[0]) * -dy + (pointer[1] - sa[1]) * dx) / k;
}

/** Where two lines of a view meet, or null when they are parallel. */
export function meet(p: { a: Vec2; b: Vec2 }, q: { a: Vec2; b: Vec2 }): Vec2 | null {
  const [d1x, d1y, d2x, d2y] = [p.b[0] - p.a[0], p.b[1] - p.a[1], q.b[0] - q.a[0], q.b[1] - q.a[1]];
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9 * Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)) return null;
  const t = ((q.a[0] - p.a[0]) * d2y - (q.a[1] - p.a[1]) * d2x) / den;
  return [p.a[0] + t * d1x, p.a[1] + t * d1y];
}

/** The end of a line farther from a point: what an angle's side is drawn to. */
export const farEnd = (l: { a: Vec2; b: Vec2 }, from: Vec2): Vec2 => (Math.hypot(l.a[0] - from[0], l.a[1] - from[1]) > Math.hypot(l.b[0] - from[0], l.b[1] - from[1]) ? l.a : l.b);

/** An item drawn as the sheet would draw it, for a preview while a tool is placing it. */
export function previewMarks(item: DrawingItem, drawn: Drawn): Mark[] {
  const views = Object.fromEntries(drawn.data.views.filter((v) => (FLAT_VIEWS as readonly string[]).includes(v.id)).map((v) => [v.id, placedOf(v, drawn.curves)]));
  return drawItems([item], views)[0]?.marks ?? [];
}

/** The automatic dimension a key names, from the drawing's data. */
export const annotationOf = (data: DrawingData, key: string): Omit<AutoAnnotation, 'marks'> | undefined => data.annotations.find((a) => a.key === key);

/** What a selected owner is, in words, for the panel's head. */
export function ownerLabel(owner: string, data: DrawingData): string {
  if (owner.startsWith('item:')) {
    const item = data.items.find((i) => i.item.id === owner.slice(5))?.item;
    return item ? `${item.id} · ${ITEM_NAMES[item.kind]}` : owner.slice(5);
  }
  if (owner.startsWith('auto:')) return annotationOf(data, owner.slice(5))?.text ?? owner.slice(5);
  if (owner.startsWith('view:')) return `${VIEW_NAMES[owner.slice(5)] ?? owner.slice(5)} view`;
  return 'Sheet';
}

export const ITEM_NAMES: Record<DrawingItem['kind'], string> = {
  distance: 'Distance',
  diameter: 'Diameter',
  radius: 'Radius',
  angle: 'Angle',
  note: 'Note',
  centre: 'Centre mark',
  line: 'Line',
  rect: 'Rectangle',
  circle: 'Circle',
};

export const VIEW_NAMES: Record<string, string> = { main: 'Main', plan: 'Plan', side: 'Side', section: 'Section A–A', iso: 'Isometric' };

/** A drag of an item: the item as it is after the pointer moved by `delta` (sheet mm) to `pointer`. */
export function draggedItem(item: DrawingItem, delta: Vec2, view?: PlacedView, pointer?: Vec2): DrawingItem {
  const [dx, dy] = delta;
  switch (item.kind) {
    case 'distance': {
      if (item.along === 'x') return { ...item, offset: item.offset + dy };
      if (item.along === 'y') return { ...item, offset: item.offset + dx };
      if (!view) return item;
      const [sa, sb] = [toSheet(view, item.a), toSheet(view, item.b)];
      const k = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]) || 1;
      return { ...item, offset: item.offset + (dx * -(sb[1] - sa[1]) + dy * (sb[0] - sa[0])) / k };
    }
    case 'diameter':
    case 'radius':
      return { ...item, leader: [item.leader[0] + dx, item.leader[1] + dy] };
    case 'angle': {
      // Its arc follows the pointer round the vertex.
      if (!view || !pointer) return item;
      const v = toSheet(view, item.vertex);
      return { ...item, radius: Math.max(2, Math.hypot(pointer[0] - v[0], pointer[1] - v[1])) };
    }
    case 'note':
      return { ...item, at: [item.at[0] + dx, item.at[1] + dy] };
    case 'line':
    case 'rect':
      return { ...item, a: [item.a[0] + dx, item.a[1] + dy], b: [item.b[0] + dx, item.b[1] + dy] };
    case 'circle':
      return { ...item, c: [item.c[0] + dx, item.c[1] + dy] };
    default:
      return item;
  }
}
