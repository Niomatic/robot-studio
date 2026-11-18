import { outlineCorners, type PcbCutout, type PcbOutline } from '@core/pcbOutline';
import type { Pcb, Vec2 } from '@core/types';

/**
 * The board's outline as the editor holds it (brief 161): its corners, the radius each is rounded to, and its cutouts.
 * Pure: every step makes a new draft, and `outlineOf` turns a draft into what `pcb.outline.set` takes.
 */
export interface OutlineDraft { points: Vec2[]; radii: number[]; cutouts: PcbCutout[] }

export const outlineDraft = (pcb: Pick<Pcb, 'width' | 'height' | 'outline'>): OutlineDraft => ({ ...outlineCorners(pcb), cutouts: structuredClone(pcb.outline?.cutouts ?? []) });

const same = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
/** Whether a draft is still the board's own rectangle, every corner rounded alike: then it stays one, with a corner radius. */
export function isBoxDraft(draft: OutlineDraft, width: number, height: number): boolean {
  const box: Vec2[] = [[0, 0], [width, 0], [width, height], [0, height]];
  return draft.points.length === 4 && draft.points.every((point, i) => same(point, box[i])) && draft.radii.every((radius) => radius === draft.radii[0]);
}

/** What the command takes: a rectangle with rounded corners while the draft is one, else an outline of its own. */
export function outlineOf(draft: OutlineDraft, width: number, height: number): PcbOutline | null {
  const cutouts = draft.cutouts.length ? { cutouts: draft.cutouts } : {};
  if (isBoxDraft(draft, width, height)) { const corner = draft.radii[0]; return corner > 0 || draft.cutouts.length ? { ...(corner > 0 ? { corner } : {}), ...cutouts } : null; }
  return { points: draft.points, ...(draft.radii.some((radius) => radius > 0) ? { radii: draft.radii } : {}), ...cutouts };
}

export const moveCorner = (draft: OutlineDraft, index: number, at: Vec2): OutlineDraft => ({ ...draft, points: draft.points.map((point, i) => i === index ? at : point) });
/** A corner put on the side after `index`, sharp. */
export const insertCorner = (draft: OutlineDraft, index: number, at: Vec2): OutlineDraft => ({ ...draft, points: [...draft.points.slice(0, index + 1), at, ...draft.points.slice(index + 1)], radii: [...draft.radii.slice(0, index + 1), 0, ...draft.radii.slice(index + 1)] });
export function removeCorner(draft: OutlineDraft, index: number): OutlineDraft {
  if (draft.points.length <= 3) throw new Error('An outline keeps at least three corners.');
  return { ...draft, points: draft.points.filter((_, i) => i !== index), radii: draft.radii.filter((_, i) => i !== index) };
}
export const roundCorner = (draft: OutlineDraft, index: number | null, radius: number): OutlineDraft => ({ ...draft, radii: draft.radii.map((value, i) => index === null || i === index ? Math.max(0, radius) : value) });

/** The middle of each side, where a new corner is pulled out of it. */
export const sideMiddles = (points: Vec2[]): Vec2[] => points.map((point, i) => { const next = points[(i + 1) % points.length]; return [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]; });

/** Where a cutout is held: its centre, or the middle of its corners. */
export function cutoutCentre(cutout: PcbCutout): Vec2 {
  if (cutout.kind !== 'polygon') return cutout.at;
  const n = cutout.points.length;
  return [cutout.points.reduce((sum, [x]) => sum + x, 0) / n, cutout.points.reduce((sum, [, y]) => sum + y, 0) / n];
}
export function moveCutout(cutout: PcbCutout, [dx, dy]: Vec2): PcbCutout {
  const at = ([x, y]: Vec2): Vec2 => [+(x + dx).toFixed(4), +(y + dy).toFixed(4)];
  return cutout.kind === 'polygon' ? { ...cutout, points: cutout.points.map(at) } : { ...cutout, at: at(cutout.at) };
}

const mm = (value: number) => `${+value.toFixed(2)}`;
/** The outline in a line: what it is, its size, its cutouts. */
export function describeOutline(pcb: Pick<Pcb, 'width' | 'height' | 'outline'>): string {
  const outline = pcb.outline, cutouts = outline?.cutouts?.length ?? 0;
  const shape = outline?.points ? `Its own · ${outline.points.length} corners${outline.radii?.some((radius) => radius > 0) ? ', rounded' : ''}` : outline?.corner ? `Rounded R${mm(outline.corner)}` : 'Rectangle';
  return `${shape} · ${mm(pcb.width)} × ${mm(pcb.height)} mm${cutouts ? ` · ${cutouts} cutout${cutouts > 1 ? 's' : ''}` : ''}`;
}
