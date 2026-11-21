import { MAKING_OP } from '../making';
import type { Bounds, FeatureTolerance, MakingOp, Manufacturing, Vec3 } from '../types';
import { stepOn, toleranceOf, type Bore } from './bores';
import { parseThread } from './thread';
import { featureLimits, formatLimits, generalTolerance, type Limits } from './tolerance';
import type { ViewRequest } from './types';
import { extent } from './views';

/**
 * The holes and bosses of a part as a drawing lists them: those of one kind in one view
 * are a group with a letter (A, B …); each has a tag (A1, A2 …) and its place measured
 * from the lower-left corner of that view. A table is used rather than a dimension to
 * every hole because it stays readable at any number of holes.
 */

export interface HolePlace {
  tag: string;
  /** From the lower-left corner of the part in its view, mm. */
  x: number;
  y: number;
  /** Its middle, in the part's own frame. */
  center: Vec3;
}

export interface HoleGroup {
  tag: string;
  view: string;
  kind: 'hole' | 'shaft';
  diameter: number;
  through: boolean;
  /** How deep a blind hole is, how long a boss. */
  length: number;
  /** The tolerance of its own this group carries, if any. */
  tolerance?: FeatureTolerance;
  /** What the diameter may deviate by, and where that comes from: a fit ("H7"), "limits" or the general class ("ISO 2768-m"). */
  limits: Limits | null;
  basis: string | null;
  /** Its thread, when it has one: the pitch and the hole a tap is run into. */
  thread?: { name: string; pitch: number; tap_drill?: number; depth?: number };
  /** The step of the part's route that works on it (counted from 1), when one names it; otherwise it is made with the part's shape. */
  made_by?: { step: number; op: MakingOp };
  places: HolePlace[];
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const round = (n: number): number => Math.round(n * 100) / 100 || 0;

/** A, B … Z, AA, AB … */
const letter = (i: number): string => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/**
 * Groups the bores by the view that shows each one as a circle (`views` in the order they
 * are preferred). `oblique` are those no view looks along: they are on no table.
 */
export function holeGroups(bores: Bore[], views: Pick<ViewRequest, 'id' | 'out' | 'right'>[], bounds: Bounds, made: Manufacturing | undefined, tolerances = made?.tolerances ?? []): { groups: HoleGroup[]; oblique: Bore[] } {
  const steps = made?.steps ?? [];
  const found = new Map<string, HoleGroup>();
  const oblique: Bore[] = [];
  for (const bore of bores) {
    const viewAt = views.findIndex((v) => Math.abs(dot(bore.axis, v.out)) > 0.999);
    if (viewAt < 0) {
      oblique.push(bore);
      continue;
    }
    const view = views[viewAt];
    const up = cross(view.out, view.right);
    const tolerance = toleranceOf(bore, tolerances);
    const depth = bore.through ? 0 : bore.length;
    const step = stepOn(bore, steps);
    // Sorted by this key the groups come out view by view, holes before bosses, small before large.
    // Position belongs to each place. Equal callouts on separate wizard positions share one row.
    const key = [viewAt, bore.kind === 'hole' ? 0 : 1, String(Math.round(bore.diameter * 1000)).padStart(9, '0'), depth, tolerance ? JSON.stringify({ ...tolerance, near: undefined }) : '', step].join('|');
    let group = found.get(key);
    if (!group) {
      const own = tolerance ? featureLimits(tolerance) : null;
      const general = made?.tolerance ? generalTolerance(made.tolerance, bore.diameter) : null;
      group = {
        tag: '',
        view: view.id,
        kind: bore.kind,
        diameter: bore.diameter,
        through: bore.through,
        length: bore.length,
        ...(tolerance ? { tolerance } : {}),
        limits: own ?? (general !== null ? { upper: general, lower: -general } : null),
        basis: own ? (tolerance!.fit ?? 'limits') : general !== null ? `ISO 2768-${made!.tolerance}` : null,
        ...(tolerance?.thread ? { thread: threadOf(tolerance) } : {}),
        ...(step >= 0 ? { made_by: { step: step + 1, op: steps[step].op } } : {}),
        places: [],
      };
      found.set(key, group);
    }
    group.places.push({ tag: '', x: round(dot(bore.center, view.right) - extent(bounds, view.right)[0]), y: round(dot(bore.center, up) - extent(bounds, up)[0]), center: bore.center });
  }
  const groups = [...found.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, g]) => g);
  for (const [i, group] of groups.entries()) {
    group.tag = letter(i);
    group.places.sort((a, b) => a.x - b.x || a.y - b.y);
    for (const [n, place] of group.places.entries()) place.tag = `${group.tag}${n + 1}`;
  }
  return { groups, oblique };
}

const threadOf = (t: FeatureTolerance): NonNullable<HoleGroup['thread']> => {
  const { name, pitch, tap_drill } = parseThread(t.thread!);
  return { name, pitch, ...(t.feature === 'hole' ? { tap_drill } : {}), ...(t.thread_depth ? { depth: t.thread_depth } : {}) };
};

/** A group in the words of a call-out: "24× Ø3.4 through", "Ø8 H7 (+0.015 / 0) × 4.5 deep · ream · Ra 1.6", "4× M3 through · tap drill Ø2.5". */
export function describeGroup(g: HoleGroup): string {
  const t = g.tolerance;
  // A thread is its own size and its own exactness: the nominal diameter is in its name.
  const size = g.thread ? g.thread.name : `Ø${g.diameter}${t?.fit ? ` ${t.fit}` : ''}${t && g.limits ? ` (${formatLimits(g.limits)})` : ''}`;
  const run = g.kind === 'shaft' ? ` boss × ${g.length} long` : g.through ? ' through' : ` × ${g.length} deep`;
  const thread = g.thread ? g.kind === 'shaft' ? ` · external thread${g.thread.depth ? ` ${g.thread.depth} long` : ''}` : `${g.thread.depth ? `, thread ${g.thread.depth} deep` : ''} · tap drill Ø${g.thread.tap_drill}` : '';
  // The step that cuts a thread is said by the thread itself.
  const by = g.made_by && !(g.thread && g.made_by.op === 'thread') ? ` · ${MAKING_OP[g.made_by.op].label.toLowerCase()}` : '';
  return `${g.places.length > 1 ? `${g.places.length}× ` : ''}${size}${run}${thread}${by}${t?.ra_um ? ` · Ra ${t.ra_um}` : ''}${t?.note ? ` · ${t.note}` : ''}`;
}

/**
 * A group as its call-out on a view says it (brief 211): the size and how far on the first line — "A · 4× Ø3.2 H12
 * through" —, its limits, thread, step and notes on a second, so that a call-out stays short beside the part.
 */
export function calloutText(g: HoleGroup): string {
  const t = g.tolerance;
  const size = g.thread ? g.thread.name : `Ø${g.diameter}${t?.fit ? ` ${t.fit}` : ''}`;
  const run = g.kind === 'shaft' ? ` boss × ${g.length} long` : g.through ? ' through' : ` × ${g.length} deep`;
  const first = `${g.tag} · ${g.places.length > 1 ? `${g.places.length}× ` : ''}${size}${run}`;
  const more = [
    !g.thread && t && g.limits ? `(${formatLimits(g.limits)})` : '',
    g.thread ? g.kind === 'shaft' ? `external thread${g.thread.depth ? ` ${g.thread.depth} long` : ''}` : `${g.thread.depth ? `thread ${g.thread.depth} deep · ` : ''}tap drill Ø${g.thread.tap_drill}` : '',
    g.made_by && !(g.thread && g.made_by.op === 'thread') ? MAKING_OP[g.made_by.op].label.toLowerCase() : '',
    t?.ra_um ? `Ra ${t.ra_um}` : '',
    t?.note ?? '',
  ].filter(Boolean);
  return more.length ? `${first}\n${more.join(' · ')}` : first;
}
