import type { Bounds, FeatureTolerance, Manufacturing, Vec3 } from '../types';
import { toleranceOf, type Bore } from './bores';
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
export function holeGroups(bores: Bore[], views: Pick<ViewRequest, 'id' | 'out' | 'right'>[], bounds: Bounds, made: Manufacturing | undefined): { groups: HoleGroup[]; oblique: Bore[] } {
  const tolerances = made?.tolerances ?? [];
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
    // Sorted by this key the groups come out view by view, holes before bosses, small before large.
    const key = [viewAt, bore.kind === 'hole' ? 0 : 1, String(Math.round(bore.diameter * 1000)).padStart(9, '0'), depth, tolerance ? tolerances.indexOf(tolerance) : -1].join('|');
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

/** A group in the words of a call-out: "24× Ø3.4 through", "Ø8 H7 (+0.015 / 0) × 4.5 deep · Ra 1.6". */
export function describeGroup(g: HoleGroup): string {
  const t = g.tolerance;
  const size = `Ø${g.diameter}${t?.fit ? ` ${t.fit}` : ''}${t && g.limits ? ` (${formatLimits(g.limits)})` : ''}`;
  const run = g.kind === 'shaft' ? ` boss × ${g.length} long` : g.through ? ' through' : ` × ${g.length} deep`;
  return `${g.places.length > 1 ? `${g.places.length}× ` : ''}${size}${run}${t?.ra_um ? ` · Ra ${t.ra_um}` : ''}${t?.note ? ` · ${t.note}` : ''}`;
}
