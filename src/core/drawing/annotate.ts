import type { Bounds, Vec2, Vec3 } from '../types';
import { leader, leaderBox, number, ordinates } from './annotations';
import { dimension } from './dimension';
import { calloutText, type HoleGroup } from './holes';
import { dot, type Placed } from './placed';
import type { DrawingSetup, FlatView } from './setup';
import type { Mark } from './types';
import { extent } from './views';

/**
 * The dimensions a drawing gives itself (brief 211), so that every size a maker needs is on the sheet, measured from
 * the part's solid: from a datum — the lower-left corner of each view — an ordinate to every face that steps the part
 * and to every hole centre (ISO 129-1, coordinate dimensioning), a call-out on each group of holes, every radius and
 * every 45° chamfer the views show, and the overall sizes where nothing else gives them. Each has a key, by which a
 * person or an agent hides or moves it; the setup says which.
 */

export interface AutoAnnotation {
  key: string;
  kind: 'size' | 'ordinates' | 'callout' | 'radius' | 'chamfer';
  view: FlatView;
  /** What it says, in words. */
  text: string;
  /** Ordinates: each value from the datum, and what is there (a face, a hole's tag, an edge). */
  values?: { value: number; of: string[] }[];
  hidden: boolean;
  /** How it was moved by hand: a set of ordinates or a size, by this much (paper mm); a leader, its elbow to here from its view's corner. */
  moved?: Vec2;
  /** A leader: where its elbow stands, paper mm from its view's lower-left corner — what moving it changes. */
  elbow?: Vec2;
  /** Empty when hidden. */
  marks: Mark[];
}

export interface AnnotateInput {
  views: Partial<Record<'main' | 'plan' | 'side', Placed>>;
  bounds: Bounds;
  /** The flat faces of the solid: a point in each and its outward normal. */
  planes: { center: Vec3; normal: Vec3 }[];
  groups: HoleGroup[];
  /** Holes dimensioned on the views (their centres among the ordinates, a call-out a group), or left to the hole table. */
  holesOnViews: boolean;
  setup?: DrawingSetup;
  /** Where a call-out's text may stand: the room of the views on the sheet. */
  area: Box;
  /** What else stands there: the section, the isometric view, the hole table. */
  obstacles?: Box[];
}

export type Box = { x0: number; y0: number; x1: number; y1: number };
const inside = (a: Box, room: Box) => a.x0 >= room.x0 && a.x1 <= room.x1 && a.y0 >= room.y0 && a.y1 <= room.y1;
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const round = (n: number) => Math.round(n * 100) / 100 || 0;

/** The positions along one axis of a view that a maker measures from its datum: faces square to it and hole centres, with the two edges. */
function positions(view: Placed, axis: 'x' | 'y', input: AnnotateInput, withFaces: boolean): Map<number, { of: string[]; feet: number[] }> {
  const along = axis === 'x' ? view.right : view.up;
  const [lo, hi] = extent(input.bounds, along);
  const found = new Map<number, { of: string[]; feet: number[] }>();
  const add = (value: number, of: string, foot?: number) => {
    const at = round(value - lo);
    const entry = found.get(at) ?? { of: [], feet: [] };
    if (!entry.of.includes(of)) entry.of.push(of);
    if (foot !== undefined) entry.feet.push(foot);
    found.set(at, entry);
  };
  add(lo, 'edge');
  add(hi, 'edge');
  if (withFaces) for (const p of input.planes) if (Math.abs(dot(p.normal, along)) > 0.999) add(dot(p.center, along), 'face');
  if (input.holesOnViews) {
    for (const g of input.groups.filter((g) => g.view === view.id)) {
      for (const h of g.places) {
        const s = view.ofPart(h.center);
        const r = (g.diameter / 2) * view.scale + 1;
        // Where its line starts: just beyond the circle, on the side of the dimensions.
        add(dot(h.center, along), h.tag, axis === 'x' ? s[1] - r : s[0] - r);
      }
    }
  }
  return found;
}

export function annotate(input: AnnotateInput): AutoAnnotation[] {
  const out: AutoAnnotation[] = [];
  const hidden = new Set(input.setup?.hidden ?? []);
  const moved = input.setup?.moved ?? {};
  const add = (a: Omit<AutoAnnotation, 'hidden' | 'moved'>) => {
    const isHidden = hidden.has(a.key);
    out.push({ ...a, hidden: isHidden, ...(moved[a.key] ? { moved: moved[a.key] } : {}), marks: isHidden ? [] : a.marks });
  };
  const shift = (key: string): Vec2 => moved[key] ?? [0, 0];

  // ── Positions from the datum, and overall sizes where nothing steps the part ──
  const { main, plan, side } = input.views;
  const depthView = plan ?? side;
  const sets: { view: Placed; axis: 'x' | 'y'; faces: boolean; size?: string }[] = [];
  // What the dimensions already take, so that a call-out stands elsewhere.
  const taken: Box[] = [...Object.values(input.views).map((v) => v!.box), ...(input.obstacles ?? [])];
  /** How far each view's own dimensions reach to its left and below it: a call-out's text stands beyond. */
  const reach = new Map<string, { left?: number; below?: number }>();
  const reached = (view: Placed, side: 'left' | 'below', at: number) => reach.set(view.id, { ...reach.get(view.id), [side]: Math.min(at, reach.get(view.id)?.[side] ?? Infinity) });
  if (main) sets.push({ view: main, axis: 'x', faces: true, size: 'width' }, { view: main, axis: 'y', faces: true, size: 'height' });
  if (plan) sets.push({ view: plan, axis: 'y', faces: true, size: 'depth' }, { view: plan, axis: 'x', faces: false });
  else if (side) sets.push({ view: side, axis: 'x', faces: true, size: depthView === side ? 'depth' : undefined });
  if (side) sets.push({ view: side, axis: 'y', faces: false }, ...(plan ? [{ view: side, axis: 'x' as const, faces: false }] : []));
  for (const { view, axis, faces, size } of sets) {
    const found = positions(view, axis, input, faces);
    const values = [...found.keys()].sort((a, b) => a - b);
    const interior = values.length > 2;
    const span = values[values.length - 1];
    const { box } = view;
    if (!interior) {
      if (!size) continue;
      const key = `size:${view.id}:${axis}`;
      const [dx, dy] = shift(key);
      const marks = axis === 'x' ? dimension([box.x0, box.y0], [box.x1, box.y0], box.y0 - 9 + dy, true, number(span)) : dimension([box.x0, box.y0], [box.x0, box.y1], box.x0 - 9 + dx, false, number(span));
      // What it takes is where it stands unmoved: moving one never moves another.
      taken.push(axis === 'x' ? { x0: box.x0 - 2, y0: box.y0 - 13, x1: box.x1 + 2, y1: box.y0 } : { x0: box.x0 - 13, y0: box.y0 - 2, x1: box.x0, y1: box.y1 + 2 });
      reached(view, axis === 'x' ? 'below' : 'left', axis === 'x' ? box.y0 - 13 : box.x0 - 13);
      add({ key, kind: 'size', view: view.id as FlatView, text: `${size} ${number(span)}`, marks });
      continue;
    }
    const key = `ord:${view.id}:${axis}`;
    const [dx, dy] = shift(key);
    const entries = values.map((v) => {
      const { feet } = found.get(v)!;
      const at = axis === 'x' ? view.onSheet([view.corner[0] + v, 0])[0] : view.onSheet([0, view.corner[1] + v])[1];
      // A face or an edge is measured from the view's border, a hole from just beyond its circle.
      const edge = axis === 'x' ? box.y0 - 1.5 : box.x0 - 1.5;
      const from = found.get(v)!.of.some((o) => o === 'edge' || o === 'face') || !feet.length ? edge : axis === 'x' ? Math.min(...feet) : Math.min(...feet);
      return { at, from, text: number(v) };
    });
    const home = axis === 'x' ? box.y0 - 6 : box.x0 - 6;
    const base = home + (axis === 'x' ? dy : dx);
    const longest = Math.max(...entries.map((e) => e.text.length)) * 1.45 + 2;
    taken.push(axis === 'x' ? { x0: box.x0 - 3, y0: home - longest, x1: box.x1 + 3, y1: box.y0 } : { x0: home - longest, y0: box.y0 - 3, x1: box.x0, y1: box.y1 + 3 });
    reached(view, axis === 'x' ? 'below' : 'left', home - longest);
    add({
      key,
      kind: 'ordinates',
      view: view.id as FlatView,
      text: `${axis === 'x' ? 'Along' : 'Up'} from the datum corner of the ${view.id} view${size ? ` (${size} ${number(span)})` : ''}: ${values.map(number).join(', ')}`,
      values: values.map((value) => ({ value, of: found.get(value)!.of })),
      marks: ordinates(axis, base, entries),
    });
  }

  // ── Call-outs: a group of holes said once, on one of its holes ──
  /** What a leader points at: a point of the view on the sheet, and the tip it gives for an elbow (on a circle, facing it). */
  type Target = { at: Vec2; tip: (elbow: Vec2) => Vec2 };
  /**
   * Where a leader's text goes: of the elbows round the view — beside it, above it, below it, past its own dimensions —
   * for any of its targets, the one where the text stands in the views' room on nothing else drawn there, with the
   * shortest leader; where none is free, the one on the fewest other things. One moved by hand stands where it was put —
   * its key's offset is its elbow's place from the view's lower-left corner, and it points at the target nearest it — and
   * keeps the place it would have had, so that the others stay where they are.
   */
  const choose = (key: string, view: Placed, targets: Target[], text: string): { tip: Vec2; elbow: Vec2 } => {
    // What stands in the way counts most, then a short leader.
    let best = Infinity;
    let pick = { tip: targets[0].tip(elbowsFor(view, targets[0].at)[0]), elbow: elbowsFor(view, targets[0].at)[0] };
    for (const t of targets) {
      for (const elbow of elbowsFor(view, t.at)) {
        const tip = t.tip(elbow);
        const b = leaderBox(elbow, tip, text);
        const cost = (inside(b, input.area) ? 0 : 1e6) + taken.filter((x) => overlaps(x, b)).length * 1e3 + Math.hypot(elbow[0] - tip[0], elbow[1] - tip[1]);
        if (cost < best) [best, pick] = [cost, { tip, elbow }];
      }
    }
    // Its own place is kept for it even when it was moved, so that moving one never moves another.
    taken.push(leaderBox(pick.elbow, pick.tip, text));
    const own = moved[key];
    if (!own) return pick;
    const elbow: Vec2 = [view.at[0] + own[0], view.at[1] + own[1]];
    const nearest = targets.reduce((a, b) => (Math.hypot(b.at[0] - elbow[0], b.at[1] - elbow[1]) < Math.hypot(a.at[0] - elbow[0], a.at[1] - elbow[1]) ? b : a));
    return { tip: nearest.tip(elbow), elbow };
  };
  /** Elbows round a view for a point on it: beside it at about its height, then above and below — nearest first. */
  const elbowsFor = (view: Placed, c: Vec2): Vec2[] => {
    const { box } = view;
    const r = reach.get(view.id) ?? {};
    const left = Math.min(box.x0, r.left ?? box.x0) - 5;
    const below = Math.min(box.y0, r.below ?? box.y0) - 5;
    const [right, above] = [box.x1 + 5, box.y1 + 5];
    const sides = c[0] >= (box.x0 + box.x1) / 2 ? [right, left] : [left, right];
    const out: Vec2[] = [];
    for (const dy of [4, -4, 10, -10, 16, -16, 24, -24, 34, -34]) for (const x of sides) out.push([x, c[1] + dy]);
    for (const dx of [8, -8, 18, -18, 30, -30]) out.push([c[0] + dx, above], [c[0] + dx, above + 7], [c[0] + dx, below], [c[0] + dx, below - 7]);
    return out;
  };
  /** A tip on a circle, facing its elbow. */
  const onCircle = (c: Vec2, r: number, elbow: Vec2): Vec2 => {
    const k = Math.hypot(elbow[0] - c[0], elbow[1] - c[1]) || 1;
    return [c[0] + ((elbow[0] - c[0]) / k) * r, c[1] + ((elbow[1] - c[1]) / k) * r];
  };
  if (input.holesOnViews) {
    for (const g of input.groups) {
      const view = input.views[g.view as 'main' | 'plan' | 'side'];
      if (!view || !g.places.length) continue;
      const r = (g.diameter / 2) * view.scale;
      const key = `callout:${g.tag}`;
      const text = calloutText(g);
      // Out past the view's border from any of its holes, so the text stands clear of the part.
      const targets = g.places.slice(0, 6).map((h): Target => {
        const c = view.ofPart(h.center);
        return { at: c, tip: (elbow) => onCircle(c, r, elbow) };
      });
      const { tip, elbow } = choose(key, view, targets, text);
      add({ key, kind: 'callout', view: view.id as FlatView, text, elbow: [elbow[0] - view.at[0], elbow[1] - view.at[1]], marks: leader(tip, elbow, text) });
    }
  }

  // ── Radii and chamfers of what each view shows ──
  for (const view of Object.values(input.views)) {
    if (!view) continue;
    const holeCentres = input.groups.filter((g) => g.view === view.id).flatMap((g) => g.places.map((h) => ({ c: view.inPlane(h.center), r: g.diameter / 2 })));
    const isBore = (c: Vec2, r: number) => holeCentres.some((h) => Math.abs(h.r - r) < 0.02 && Math.hypot(h.c[0] - c[0], h.c[1] - c[1]) < 0.02);
    const arcs = view.lines.visible.filter((c): c is Extract<typeof c, { kind: 'arc' }> => c.kind === 'arc' && c.to - c.from < 359.5 && c.r > 0.05 && !isBore(c.c, c.r));
    const byRadius = new Map<number, typeof arcs>();
    for (const a of arcs) byRadius.set(round(a.r), [...(byRadius.get(round(a.r)) ?? []), a]);
    for (const [r, list] of [...byRadius.entries()].sort((a, b) => a[0] - b[0])) {
      const key = `radius:${view.id}:${r}`;
      const text = `${list.length > 1 ? `${list.length}× ` : ''}R${number(r)}`;
      // On any of its arcs, outward from the middle of the arc.
      const targets = list.slice(0, 8).map((a): Target => {
        const mid = ((a.from + a.to) / 2) * (Math.PI / 180);
        const at = view.onSheet([a.c[0] + Math.cos(mid) * a.r, a.c[1] + Math.sin(mid) * a.r]);
        return { at, tip: () => at };
      });
      const { tip, elbow } = choose(key, view, targets, text);
      add({ key, kind: 'radius', view: view.id as FlatView, text, elbow: [elbow[0] - view.at[0], elbow[1] - view.at[1]], marks: leader(tip, elbow, text) });
    }
    // A chamfer: a short line at 45° between two lines along the axes.
    const straight = view.lines.visible.filter((c): c is Extract<typeof c, { kind: 'line' }> => c.kind === 'line');
    const axial = straight.filter((l) => Math.abs(l.a[0] - l.b[0]) < 1e-3 || Math.abs(l.a[1] - l.b[1]) < 1e-3);
    const meets = (p: Vec2) => axial.some((l) => Math.hypot(l.a[0] - p[0], l.a[1] - p[1]) < 0.01 || Math.hypot(l.b[0] - p[0], l.b[1] - p[1]) < 0.01);
    const smallest = Math.min(...view.size);
    const chamfers = straight.filter((l) => {
      const [dx, dy] = [Math.abs(l.b[0] - l.a[0]), Math.abs(l.b[1] - l.a[1])];
      const length = Math.hypot(dx, dy);
      return length > 0.05 && length < smallest / 3 && Math.abs(dx - dy) < length * 0.01 && meets(l.a) && meets(l.b);
    });
    const bySize = new Map<number, typeof chamfers>();
    for (const l of chamfers) {
      const size = round(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / Math.SQRT2);
      bySize.set(size, [...(bySize.get(size) ?? []), l]);
    }
    for (const [size, list] of bySize) {
      const key = `chamfer:${view.id}:${size}`;
      const text = `${list.length > 1 ? `${list.length}× ` : ''}${number(size)} × 45°`;
      const targets = list.slice(0, 8).map((l): Target => {
        const at = view.onSheet([(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]);
        return { at, tip: () => at };
      });
      const { tip, elbow } = choose(key, view, targets, text);
      add({ key, kind: 'chamfer', view: view.id as FlatView, text, elbow: [elbow[0] - view.at[0], elbow[1] - view.at[1]], marks: leader(tip, elbow, text) });
    }
  }
  return out;
}
