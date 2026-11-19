import type { Vec2 } from '../types';
import { alignedDimension, angleBetween, angleDimension, dimensionLabel, leader } from './annotations';
import { centreCross, dimension } from './dimension';
import { onGeometry, type Placed } from './placed';
import type { DrawingItem, FlatView } from './setup';
import type { Curve2, Mark } from './types';

/**
 * What a person or an agent added to a drawing (brief 211), as marks on the sheet — and, for a dimension, the value
 * it measures from the view's geometry. A point that no longer lies on what its view shows (the part changed under
 * it) makes the item "dangling": still drawn, said so.
 */

export interface DrawnItem {
  item: DrawingItem;
  marks: Mark[];
  /** A dimension: what it measures, mm or degrees. */
  value?: number;
  /** A dimension's number as written. */
  label?: string;
  dangling?: boolean;
  /** Why it is not on the sheet. */
  missing?: string;
}

const curvesOf = (view: Placed): Curve2[] => [...view.lines.visible, ...view.lines.hidden, ...(view.lines.cut ?? []).flat()];
const thin = (a: Vec2, b: Vec2): Mark => ({ kind: 'line', a, b, stroke: 'thin' });

/** The value a dimension item measures in its view's plane. */
export function measureItem(item: DrawingItem): number | undefined {
  if (item.kind === 'distance') {
    const [dx, dy] = [Math.abs(item.b[0] - item.a[0]), Math.abs(item.b[1] - item.a[1])];
    return item.along === 'x' ? dx : item.along === 'y' ? dy : Math.hypot(dx, dy);
  }
  if (item.kind === 'diameter') return item.r * 2;
  if (item.kind === 'radius') return item.r;
  if (item.kind === 'angle') return angleBetween(item.vertex, item.a, item.b);
  return undefined;
}

function onView(item: Exclude<Extract<DrawingItem, { view: FlatView }>, { kind: 'note' }>, view: Placed): { marks: Mark[]; label?: string; dangling: boolean } {
  const curves = curvesOf(view);
  const s = view.onSheet;
  const value = measureItem(item);
  switch (item.kind) {
    case 'distance': {
      const label = dimensionLabel(value!, item);
      const [a, b] = [s(item.a), s(item.b)];
      const marks = item.along === 'x' ? dimension(a, b, a[1] + item.offset, true, label) : item.along === 'y' ? dimension(a, b, a[0] + item.offset, false, label) : alignedDimension(a, b, item.offset, label);
      return { marks, label, dangling: !onGeometry(item.a, curves) || !onGeometry(item.b, curves) };
    }
    case 'diameter':
    case 'radius': {
      const label = dimensionLabel(value!, item, item.kind);
      const c = s(item.c);
      const r = item.r * view.scale;
      const k = Math.hypot(item.leader[0], item.leader[1]) || 1;
      const dir: Vec2 = [item.leader[0] / k, item.leader[1] / k];
      const tip: Vec2 = [c[0] + dir[0] * r, c[1] + dir[1] * r];
      const elbow: Vec2 = k > r + 2 ? [c[0] + item.leader[0], c[1] + item.leader[1]] : [c[0] + dir[0] * (r + 6), c[1] + dir[1] * (r + 6)];
      const ring = curves.some((cu) => cu.kind === 'arc' && Math.abs(cu.r - item.r) < 0.02 && Math.hypot(cu.c[0] - item.c[0], cu.c[1] - item.c[1]) < 0.02);
      return { marks: leader(tip, elbow, label), label, dangling: !ring };
    }
    case 'angle': {
      const label = dimensionLabel(value!, item, 'angle');
      return { marks: angleDimension(s(item.vertex), s(item.a), s(item.b), item.radius, label), label, dangling: ![item.vertex, item.a, item.b].every((p) => onGeometry(p, curves)) };
    }
    case 'centre':
      return { marks: centreCross(s(item.c), item.r * view.scale), dangling: !curves.some((cu) => cu.kind === 'arc' && Math.hypot(cu.c[0] - item.c[0], cu.c[1] - item.c[1]) < 0.02) };
  }
}

export function drawItems(items: DrawingItem[], views: Partial<Record<FlatView, Placed>>): DrawnItem[] {
  return items.map((item): DrawnItem => {
    const owner = `item:${item.id}`;
    const own = (marks: Mark[]) => marks.map((m) => ({ ...m, owner }));
    if (item.kind === 'distance' || item.kind === 'diameter' || item.kind === 'radius' || item.kind === 'angle' || item.kind === 'centre') {
      const view = views[item.view];
      if (!view) return { item, marks: [], missing: `the ${item.view} view is left out` };
      const drawn = onView(item, view);
      return { item, marks: own(drawn.marks), ...(measureItem(item) !== undefined ? { value: Math.round(measureItem(item)! * 1000) / 1000 } : {}), ...(drawn.label ? { label: drawn.label } : {}), ...(drawn.dangling ? { dangling: true } : {}) };
    }
    switch (item.kind) {
      case 'note': {
        const size = item.size ?? 3.5;
        const target = item.leader ? ('view' in item.leader ? views[item.leader.view]?.onSheet(item.leader.p) : item.leader.at) : undefined;
        const lines = item.text.split('\n');
        const marks: Mark[] = target ? leader(target, item.at, item.text, size) : lines.map((text, i): Mark => ({ kind: 'text', at: [item.at[0], item.at[1] - i * size * 1.35], text, size, ...(item.bold ? { bold: true } : {}) }));
        const dangling = !!item.leader && 'view' in item.leader && !!views[item.leader.view] && !onGeometry(item.leader.p, curvesOf(views[item.leader.view]!));
        return { item, marks: own(marks), ...(dangling ? { dangling: true } : {}), ...(item.leader && 'view' in item.leader && !target ? { missing: `its leader points into the ${item.leader.view} view, which is left out` } : {}) };
      }
      case 'line':
        return { item, marks: own([thin(item.a, item.b)]) };
      case 'rect': {
        const [a, b] = [item.a, item.b];
        return { item, marks: own([{ kind: 'poly', points: [a, [b[0], a[1]], b, [a[0], b[1]], a], stroke: 'thin' }]) };
      }
      case 'circle':
        return { item, marks: own([{ kind: 'arc', c: item.c, r: item.r, from: 0, to: 360, stroke: 'thin' }]) };
      default:
        return { item, marks: [] };
    }
  });
}
