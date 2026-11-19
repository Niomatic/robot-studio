import type { Vec2 } from '../types';
import { PAPER_NAMES, SCALES, type PaperName } from './layout';
import type { ViewId } from './views';

/**
 * What a person or an agent changed on a part's drawing (brief 211). The drawing itself is derived from the solid, as
 * before; this is what is laid over it and kept with the part (`manufacturing.drawing`): the paper and the scale, views
 * left out or moved, the drawing's own dimensions hidden or moved, and the dimensions, notes and lines added by hand.
 *
 * Whatever is drawn on a view is kept in that view's own plane — mm of the part, as the kernel projects the view — so
 * it moves with the view and keeps its size at any scale; offsets of dimension lines and texts are paper mm.
 */

/** The views a dimension can be drawn on: the isometric view is a picture, never measured. */
export const FLAT_VIEWS = ['main', 'plan', 'side', 'section'] as const;
export type FlatView = (typeof FLAT_VIEWS)[number];
/** The views that can be left out: the main view never is. */
export const OPTIONAL_VIEWS = ['plan', 'side', 'section', 'iso'] as const;
export type OptionalView = (typeof OPTIONAL_VIEWS)[number];

/** How a dimension's number is written beyond its value: a tolerance, a fit, words in its place, a prefix ("4×"). */
export interface DimensionText {
  /** Written instead of the measured value. */
  text?: string;
  /** Before the value: "4×", "2× ". */
  prefix?: string;
  /** Limit deviations, mm: +upper / lower ("±0.1" when they are equal and opposite). */
  upper?: number;
  lower?: number;
  /** An ISO 286 class after the value: "H7", "g6". */
  fit?: string;
  /** A reference (auxiliary) dimension: drawn in brackets, not to be made to. */
  reference?: boolean;
}

export type DrawingItem =
  /** The distance between two points of a view: along its x, its y, or as the crow flies. `offset`: how far the dimension line stands from `a`, paper mm, the sign telling the side. */
  | ({ id: string; kind: 'distance'; view: FlatView; a: Vec2; b: Vec2; along: 'x' | 'y' | 'aligned'; offset: number } & DimensionText)
  /** A circle or an arc of a view, by its diameter or its radius; `leader` is where its text stands, paper mm from the centre. */
  | ({ id: string; kind: 'diameter' | 'radius'; view: FlatView; c: Vec2; r: number; leader: Vec2 } & DimensionText)
  /** The angle at `vertex` from the line to `a` round to the line to `b` (the smaller one); `radius` of its arc, paper mm. */
  | ({ id: string; kind: 'angle'; view: FlatView; vertex: Vec2; a: Vec2; b: Vec2; radius: number } & DimensionText)
  /** Text on the sheet (sheet mm); with a leader to a point of a view, or of the sheet. */
  | { id: string; kind: 'note'; at: Vec2; text: string; size?: number; bold?: boolean; leader?: { view: FlatView; p: Vec2 } | { at: Vec2 } }
  /** A centre mark on a circle of a view. */
  | { id: string; kind: 'centre'; view: FlatView; c: Vec2; r: number }
  /** Lines drawn on the sheet, sheet mm, thin. */
  | { id: string; kind: 'line'; a: Vec2; b: Vec2 }
  | { id: string; kind: 'rect'; a: Vec2; b: Vec2 }
  | { id: string; kind: 'circle'; c: Vec2; r: number };

export type DrawingItemKind = DrawingItem['kind'];
export const DIMENSION_KINDS: DrawingItemKind[] = ['distance', 'diameter', 'radius', 'angle'];

export interface DrawingSetup {
  paper?: PaperName;
  /** A standard scale asked for (ISO 5455); left out, the largest that fits. */
  scale?: number;
  /** Views left out. */
  hide?: OptionalView[];
  /** Where a view stands: its lower-left corner on the sheet, mm; left out, where the layout puts it. */
  at?: Partial<Record<ViewId, Vec2>>;
  /** Holes dimensioned on the views (ordinates and call-outs), or listed in a table; left out, chosen by how many there are. */
  holes?: 'dimensioned' | 'table';
  /** The drawing's own dimensions not drawn, by key. */
  hidden?: string[];
  /** The drawing's own dimensions moved, by key: paper mm. */
  moved?: Record<string, Vec2>;
  items?: DrawingItem[];
  /** The title block's field that is not the part's own: who drew it. */
  title?: { drawn?: string };
}

export const MAX_ITEMS = 500;
const LIMIT = 5000;

const fail = (what: string): never => {
  throw new Error(`drawing ${what}`);
};
const num = (v: unknown, what: string, lo = -LIMIT, hi = LIMIT): number => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : fail(`${what} must be a number from ${lo} to ${hi}.`));
const vec = (v: unknown, what: string): Vec2 => (Array.isArray(v) && v.length === 2 ? [num(v[0], `${what}[0]`), num(v[1], `${what}[1]`)] : fail(`${what} must be [x, y].`));
const text = (v: unknown, what: string, max = 300): string => (typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b-\u001f]/.test(v) ? v : fail(`${what} must be text of at most ${max} characters.`));
const view = (v: unknown, what: string): FlatView => ((FLAT_VIEWS as readonly unknown[]).includes(v) ? (v as FlatView) : fail(`${what} must be one of ${FLAT_VIEWS.join(', ')} — the isometric view is not measured.`));
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

function dimensionText(raw: Record<string, unknown>): DimensionText {
  const out: DimensionText = {};
  if (raw.text !== undefined && raw.text !== '') out.text = text(raw.text, 'text', 60);
  if (raw.prefix !== undefined && raw.prefix !== '') out.prefix = text(raw.prefix, 'prefix', 12);
  if (raw.upper !== undefined) out.upper = num(raw.upper, 'upper', -50, 50);
  if (raw.lower !== undefined) out.lower = num(raw.lower, 'lower', -50, 50);
  if (out.upper !== undefined && out.lower !== undefined && out.upper < out.lower) fail('upper must not be below lower.');
  if (raw.fit !== undefined && raw.fit !== '') out.fit = /^[A-Za-z]{1,2}\d{1,2}$/.test(String(raw.fit)) ? String(raw.fit) : fail('fit must be an ISO 286 class such as "H7" or "g6".');
  if (raw.reference) out.reference = true;
  return out;
}

/** An item as it may be kept: every field checked, nothing else kept. */
export function normalizeItem(raw: unknown): DrawingItem {
  if (!raw || typeof raw !== 'object') fail('item must be an object.');
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : fail('item id must be a short name ("D1").');
  switch (r.kind) {
    case 'distance': {
      const along = r.along === 'x' || r.along === 'y' || r.along === 'aligned' ? r.along : fail('distance "along" must be "x", "y" or "aligned".');
      const [a, b] = [vec(r.a, 'a'), vec(r.b, 'b')];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) fail('distance needs two different points.');
      return { id, kind: 'distance', view: view(r.view, 'view'), a, b, along, offset: num(r.offset ?? 10, 'offset', -400, 400), ...dimensionText(r) };
    }
    case 'diameter':
    case 'radius':
      return { id, kind: r.kind, view: view(r.view, 'view'), c: vec(r.c, 'c'), r: num(r.r, 'r', 1e-3), leader: r.leader === undefined ? [12, 12] : vec(r.leader, 'leader'), ...dimensionText(r) };
    case 'angle':
      return { id, kind: 'angle', view: view(r.view, 'view'), vertex: vec(r.vertex, 'vertex'), a: vec(r.a, 'a'), b: vec(r.b, 'b'), radius: num(r.radius ?? 12, 'radius', 2, 400), ...dimensionText(r) };
    case 'note': {
      const out: DrawingItem = { id, kind: 'note', at: vec(r.at, 'at'), text: text(r.text, 'text') };
      if (!out.text.trim()) fail('a note needs text.');
      if (r.size !== undefined) out.size = num(r.size, 'size', 1.8, 14);
      if (r.bold) out.bold = true;
      if (r.leader && typeof r.leader === 'object') {
        const l = r.leader as Record<string, unknown>;
        out.leader = l.view !== undefined ? { view: view(l.view, 'leader view'), p: vec(l.p, 'leader p') } : { at: vec(l.at, 'leader at') };
      }
      return out;
    }
    case 'centre':
      return { id, kind: 'centre', view: view(r.view, 'view'), c: vec(r.c, 'c'), r: num(r.r, 'r', 1e-3) };
    case 'line':
    case 'rect':
      return { id, kind: r.kind, a: vec(r.a, 'a'), b: vec(r.b, 'b') };
    case 'circle':
      return { id, kind: 'circle', c: vec(r.c, 'c'), r: num(r.r, 'r', 0.1) };
    default:
      return fail(`item kind must be one of distance, diameter, radius, angle, note, centre, line, rect, circle.`);
  }
}

/** A drawing setup as it may be kept, or undefined when it says nothing. */
export function normalizeSetup(raw: unknown): DrawingSetup | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object') fail('setup must be an object.');
  const r = raw as Record<string, unknown>;
  const out: DrawingSetup = {};
  if (r.paper !== undefined) out.paper = PAPER_NAMES.includes(r.paper as PaperName) ? (r.paper as PaperName) : fail(`paper must be one of ${PAPER_NAMES.join(', ')}.`);
  if (r.scale !== undefined) out.scale = SCALES.includes(r.scale as number) ? (r.scale as number) : fail(`scale must be a standard scale: ${SCALES.join(', ')}.`);
  if (Array.isArray(r.hide) && r.hide.length) out.hide = [...new Set(r.hide.map((v) => ((OPTIONAL_VIEWS as readonly unknown[]).includes(v) ? (v as OptionalView) : fail(`hide takes ${OPTIONAL_VIEWS.join(', ')}.`))))];
  if (r.at && typeof r.at === 'object') {
    const at = Object.entries(r.at as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined);
    if (at.length) out.at = Object.fromEntries(at.map(([k, v]) => [['main', 'plan', 'side', 'section', 'iso'].includes(k) ? k : fail(`at: "${k}" is no view.`), vec(v, `at.${k}`)]));
  }
  if (r.holes !== undefined) out.holes = r.holes === 'dimensioned' || r.holes === 'table' ? r.holes : fail('holes must be "dimensioned" or "table".');
  if (Array.isArray(r.hidden) && r.hidden.length) out.hidden = [...new Set(r.hidden.map((k) => text(k, 'hidden key', 80)))].slice(0, 2000);
  if (r.moved && typeof r.moved === 'object') {
    const moved = Object.entries(r.moved as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined);
    if (moved.length) out.moved = Object.fromEntries(moved.slice(0, 2000).map(([k, v]) => [text(k, 'moved key', 80), vec(v, `moved.${k}`)]));
  }
  if (Array.isArray(r.items) && r.items.length) {
    if (r.items.length > MAX_ITEMS) fail(`holds at most ${MAX_ITEMS} items.`);
    const items = r.items.map(normalizeItem);
    if (new Set(items.map((i) => i.id)).size !== items.length) fail('items must have ids of their own.');
    out.items = items;
  }
  if (r.title && typeof r.title === 'object') {
    const t = r.title as Record<string, unknown>;
    if (t.drawn) out.title = { drawn: text(t.drawn, 'title.drawn', 40) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** The next id of an item of this kind: D… dimensions, N… notes, C… centre marks, L… lines and shapes. */
export function nextItemId(items: DrawingItem[] | undefined, kind: DrawingItemKind): string {
  const letter = DIMENSION_KINDS.includes(kind) ? 'D' : kind === 'note' ? 'N' : kind === 'centre' ? 'C' : 'L';
  const used = new Set((items ?? []).map((i) => i.id));
  let n = 1;
  while (used.has(`${letter}${n}`)) n++;
  return `${letter}${n}`;
}
