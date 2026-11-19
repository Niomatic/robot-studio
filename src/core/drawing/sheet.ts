import { MAKING_OP, stepNote, stockText } from '../making';
import { PROCESS_LABEL, type Bounds, type MakingOp, type ModuleDef, type Projection, type Vec2, type Vec3 } from '../types';
import { boresOf, describeTolerance, unmatched, type Bore } from './bores';
import { arrow, centreCross, dimension, TEXT } from './dimension';
import { hatchLines, loopOf } from './hatch';
import { describeGroup, holeGroups, type HoleGroup } from './holes';
import { COLUMN, layoutViews, NOTES, scaleName, SHEET } from './layout';
import { fitText } from './text';
import { frame as sheetFrame, notes as noteMarks, titleBlock, type TitleFields } from './titleBlock';
import { generalTolerance, TOLERANCE_CLASS_LABEL, type Limits } from './tolerance';
import type { Curve2, DrawingGeometry, Mark, Sheet, Stroke, ViewLines, ViewRequest } from './types';
import { extent, type Frame, type ViewId } from './views';

/**
 * A manufacturing drawing of one made part, put together from what the kernel measured
 * and what the part says about how it is made: the views in their places, the overall
 * sizes, every hole tagged and tabled with its tolerance, a section, the title block.
 * Pure: the same input always gives the same sheet.
 */

export interface DrawingInput {
  def: Pick<ModuleDef, 'id' | 'name' | 'mass_g' | 'manufacturing'>;
  bounds: Bounds;
  frame: Frame;
  projection: Projection;
  /** The views that were asked of the kernel, and what it answered. */
  views: (ViewRequest & { id: ViewId })[];
  geometry: DrawingGeometry;
  project: string;
  /** How many of this part the robot has. */
  quantity: number;
  date: string;
}

/** The drawing as data: what an agent reads instead of looking at the sheet. */
export interface DrawingData {
  module: string;
  name: string;
  sheet: string;
  scale: string;
  projection: Projection;
  title: TitleFields;
  views: { id: string; seen_from: Vec3; scale: string; cut_at?: number }[];
  /** Overall sizes, each with what it may deviate by under the general tolerance. */
  dimensions: { view: string; what: string; value: number; limits: Limits | null; basis: string | null }[];
  holes: (HoleGroup & { callout: string })[];
  /** What it is cut from, in words; absent when it does not say. */
  stock?: string;
  /** How it is made, step by step, each with the holes (their tags) it works on; empty when it does not say. */
  route: { step: number; op: MakingOp; label: string; note?: string; holes: string[] }[];
  notes: string[];
  /** What this sheet could not show or apply. */
  warnings: string[];
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => a.map((n) => n / Math.hypot(...a)) as Vec3;
const number = (n: number): string => String(Math.round(n * 100) / 100);

/** One view in its place: how a point of the view's plane, or of the part, lands on the sheet. */
interface Placed {
  request: ViewRequest;
  lines: ViewLines;
  scale: number;
  onSheet(p: Vec2): Vec2;
  ofPart(p: Vec3): Vec2;
}

function place(request: ViewRequest, lines: ViewLines, corner: Vec2, at: Vec2, scale: number): Placed {
  const right = unit(request.right);
  const up = cross(unit(request.out), right);
  const onSheet = (p: Vec2): Vec2 => [at[0] + (p[0] - corner[0]) * scale, at[1] + (p[1] - corner[1]) * scale];
  return { request, lines, scale, onSheet, ofPart: (p) => onSheet([dot(p, right), dot(p, up)]) };
}

function drawn(curve: Curve2, view: Placed, stroke: Stroke): Mark {
  if (curve.kind === 'line') return { kind: 'line', a: view.onSheet(curve.a), b: view.onSheet(curve.b), stroke };
  if (curve.kind === 'arc') return { kind: 'arc', c: view.onSheet(curve.c), r: curve.r * view.scale, from: curve.from, to: curve.to, stroke };
  return { kind: 'poly', points: curve.points.map(view.onSheet), stroke };
}

/** The same curve whichever way round it was found: a hidden edge that lies under a visible one is not drawn twice. */
function sameAs(curve: Curve2): string {
  const p = (v: Vec2) => `${v[0].toFixed(3)},${v[1].toFixed(3)}`;
  if (curve.kind === 'line') return ['l', ...[p(curve.a), p(curve.b)].sort()].join(' ');
  if (curve.kind === 'arc') return ['a', p(curve.c), curve.r.toFixed(3), curve.from.toFixed(2), curve.to.toFixed(2)].join(' ');
  return ['p', ...[p(curve.points[0]), p(curve.points[curve.points.length - 1])].sort(), curve.points.length].join(' ');
}

function outline(view: Placed): Mark[] {
  const seen = new Set(view.lines.visible.map(sameAs));
  return [...view.lines.hidden.filter((c) => !seen.has(sameAs(c))).map((c) => drawn(c, view, 'hidden')), ...view.lines.visible.map((c) => drawn(c, view, 'visible'))];
}

/** Centre lines of the bores that lie in the plane of a view (`inPlane` narrows them further), reaching 2 mm past each end. */
function axes(view: Placed, bores: Bore[], inPlane: (b: Bore) => boolean = () => true): Mark[] {
  return bores
    .filter((b) => Math.abs(dot(b.axis, unit(view.request.out))) < 1e-6 && inPlane(b))
    .map((b): Mark => {
      const end = (k: number): Vec3 => [b.center[0] + b.axis[0] * k, b.center[1] + b.axis[1] * k, b.center[2] + b.axis[2] * k];
      const reach = b.length / 2 + 2 / view.scale;
      return { kind: 'line', a: view.ofPart(end(-reach)), b: view.ofPart(end(reach)), stroke: 'centre' };
    });
}

/** The holes a view shows as circles: a centre cross and a tag each, and the corner their places are measured from. */
function tags(view: Placed, groups: HoleGroup[], corner: Vec2): Mark[] {
  const mine = groups.filter((g) => g.view === view.request.id);
  if (!mine.length) return [];
  const marks: Mark[] = [{ kind: 'arc', c: corner, r: 0.9, from: 0, to: 360, stroke: 'thin' }, { kind: 'text', at: [corner[0] - 1.6, corner[1] - 3.4], text: '0', size: 2.2, anchor: 'end' }];
  // Two holes on one axis (a screw hole over a bearing seat) share a centre: each further tag goes to the next corner round it.
  const sharing = new Map<string, number>();
  for (const group of mine) {
    const r = (group.diameter / 2) * view.scale;
    for (const hole of group.places) {
      const c = view.ofPart(hole.center);
      const spot = `${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
      const nth = sharing.get(spot) ?? 0;
      sharing.set(spot, nth + 1);
      const [dx, dy] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][nth % 4];
      const reach = r * 0.71 + 0.6;
      marks.push(...(nth ? [] : centreCross(c, r)), { kind: 'text', at: [c[0] + dx * reach, c[1] + dy * reach - (dy < 0 ? 1.6 : 0)], text: hole.tag, size: 2, ...(dx < 0 ? { anchor: 'end' as const } : {}) });
    }
  }
  return marks;
}

/** The line a section is cut along, on the view it is cut from: thick at its ends, an arrow at each pointing the way the section is seen. */
function cuttingLine(x: number, width: number, y: number): Mark[] {
  const [x0, x1] = [x - 5, x + width + 5];
  const marks: Mark[] = [{ kind: 'line', a: [x0, y], b: [x1, y], stroke: 'centre' }];
  for (const [end, inward] of [[x0, 1], [x1, -1]] as const) {
    marks.push({ kind: 'line', a: [end, y], b: [end + inward * 4, y], stroke: 'visible' }, { kind: 'line', a: [end, y + 7], b: [end, y], stroke: 'thin' }, arrow([end, y], [0, -1]), { kind: 'text', at: [end, y + 8], text: 'A', size: 3.5, bold: true, anchor: 'middle' });
  }
  return marks;
}

/**
 * The table of holes and bosses, standing on the foot of the right-hand column: a line for
 * each group, a line for each place — in one column while they are few, in two after that.
 * `top` is where it ends, `left` how many lines found no room.
 */
function holeTable(groups: HoleGroup[]): { marks: Mark[]; left: number; top: number } {
  const size = 2.2;
  const step = 3.3;
  const lines = groups.flatMap((g) => [{ group: g }, ...g.places.map((hole) => ({ hole }))]);
  if (!lines.length) return { marks: [], left: 0, top: COLUMN.y0 };
  const columns = lines.length > 26 ? 2 : 1;
  const rows = Math.min(Math.ceil(lines.length / columns), Math.floor((COLUMN.most - 8) / step));
  const width = (COLUMN.x1 - COLUMN.x0) / columns;
  const top = COLUMN.y0 + rows * step + 8;
  const shown = lines.slice(0, rows * columns);
  const marks: Mark[] = [{ kind: 'text', at: [COLUMN.x0, top - 2.5], text: 'HOLES AND BOSSES · X, Y from corner 0 of their view', size, bold: true }];
  for (const [i, line] of shown.entries()) {
    const x = COLUMN.x0 + Math.floor(i / rows) * width;
    const y = top - 7 - (i % rows) * step;
    if ('group' in line) marks.push({ kind: 'text', at: [x, y], text: fitText(`${line.group.tag}  ${describeGroup(line.group)}`, (width - 2) * 0.92, size, true), size, bold: true });
    else marks.push({ kind: 'text', at: [x + 2, y], text: line.hole.tag, size }, { kind: 'text', at: [x + 26, y], text: number(line.hole.x), size, anchor: 'end' }, { kind: 'text', at: [x + 42, y], text: number(line.hole.y), size, anchor: 'end' });
  }
  return { marks, left: lines.length - shown.length, top };
}

export function composeDrawing(input: DrawingInput): { sheet: Sheet; data: DrawingData } {
  const { def, bounds, frame, projection, geometry } = input;
  const made = def.manufacturing;
  const size = [frame.u, frame.v, frame.w].map((axis) => extent(bounds, axis)[1] - extent(bounds, axis)[0]) as [number, number, number];
  const layout = layoutViews(size, projection);
  const request = (id: ViewId) => input.views.find((v) => v.id === id)!;
  const answer = (id: ViewId): ViewLines => geometry.views.find((v) => v.id === id) ?? { id, visible: [], hidden: [], error: 'the kernel returned no such view' };
  const flat = (id: Exclude<ViewId, 'iso'>): Placed => {
    const r = request(id);
    return place(r, answer(id), [extent(bounds, r.right)[0], extent(bounds, cross(r.out, r.right))[0]], layout.at[id], layout.scale);
  };
  const [main, plan, side, section] = [flat('main'), flat('plan'), flat('side'), flat('section')];
  const bores = boresOf(geometry.cylinders);
  const { groups, oblique } = holeGroups(bores, [main, plan, side].map((v) => v.request), bounds, made);
  const [u, v, w] = size.map((n) => n * layout.scale);
  const marks: Mark[] = [...sheetFrame()];
  const warnings: string[] = [];

  for (const view of [main, plan, side]) marks.push(...outline(view), ...axes(view, bores), ...tags(view, groups, view.onSheet([extent(bounds, view.request.right)[0], extent(bounds, cross(view.request.out, view.request.right))[0]])));

  // The section: what the cut left, the cut faces hatched, and the axes of the holes the plane goes through.
  const cutAt = section.request.cutAt!;
  if (section.lines.error) warnings.push(`Section A–A is not drawn: ${section.lines.error}.`);
  else {
    const loops = (section.lines.cut ?? []).map((wire) => loopOf(wire).map(section.onSheet));
    marks.push(...outline(section), ...hatchLines(loops, 2.2).map(([a, b]): Mark => ({ kind: 'line', a, b, stroke: 'thin' })), ...axes(section, bores, (b) => Math.abs(dot(b.center, section.request.out) - cutAt) < 1e-3));
    marks.push({ kind: 'text', at: [layout.at.section[0] + u / 2, layout.at.section[1] + w + 3], text: 'A–A', size: 3.5, bold: true, anchor: 'middle' });
    marks.push(...cuttingLine(layout.at.main[0], u, layout.at.main[1] + (cutAt - extent(bounds, frame.v)[0]) * layout.scale));
  }

  // Overall sizes: width and height on the main view, depth on the plan.
  const [mx, my] = layout.at.main;
  const [px, py] = layout.at.plan;
  marks.push(...dimension([mx, my], [mx + u, my], my - 9, true, number(size[0])), ...dimension([mx, my], [mx, my + v], mx - 9, false, number(size[1])), ...dimension([px, py], [px, py + w], px - 9, false, number(size[2])));
  const general = (value: number) => (made?.tolerance ? generalTolerance(made.tolerance, value) : null);
  const dimensions = (['width', 'height', 'depth'] as const).map((what, i) => {
    const pm = general(size[i]);
    return { view: i < 2 ? 'main' : 'plan', what, value: Math.round(size[i] * 1000) / 1000, limits: pm !== null ? { upper: pm, lower: -pm } : null, basis: pm !== null ? `ISO 2768-${made!.tolerance}` : null };
  });

  const table = holeTable(groups);
  marks.push(...table.marks);

  // The isometric view is a picture: at the scale of the sheet when that fits above the table, as large as fits otherwise.
  const iso = request('iso');
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [i & 1 ? bounds.max[0] : bounds.min[0], i & 2 ? bounds.max[1] : bounds.min[1], i & 4 ? bounds.max[2] : bounds.min[2]]);
  const flatIso = place(iso, answer('iso'), [0, 0], [0, 0], 1);
  const spread = [0, 1].map((k) => corners.map((c) => flatIso.ofPart(c)[k]));
  const isoSize: Vec2 = [Math.max(...spread[0]) - Math.min(...spread[0]), Math.max(...spread[1]) - Math.min(...spread[1])];
  const isoFoot = table.top + 12;
  const isoRoom: Vec2 = [COLUMN.x1 - COLUMN.x0, COLUMN.y1 - isoFoot];
  const isoScale = Math.min(layout.scale, isoRoom[0] / isoSize[0], isoRoom[1] / isoSize[1]);
  const isoAt: Vec2 = [COLUMN.x0 + (isoRoom[0] - isoSize[0] * isoScale) / 2, isoFoot + (isoRoom[1] - isoSize[1] * isoScale) / 2];
  marks.push(...outline(place(iso, answer('iso'), [Math.min(...spread[0]), Math.min(...spread[1])], isoAt, isoScale)));
  if (isoScale < layout.scale) marks.push({ kind: 'text', at: [(COLUMN.x0 + COLUMN.x1) / 2, isoAt[1] - 6], text: '(not to scale)', size: TEXT, anchor: 'middle' });

  for (const view of [main, plan, side, { lines: answer('iso') }]) if (view.lines.error) warnings.push(`A view is not drawn: ${view.lines.error}.`);
  const stray = unmatched(bores, made?.tolerances ?? []);
  for (const t of stray) warnings.push(`A tolerance applies to nothing: no ${describeTolerance(t)} was found on the part.`);
  if (oblique.length) warnings.push(`${oblique.length} round ${oblique.length === 1 ? 'face is' : 'faces are'} square to no view and not in the table: ${oblique.map((b) => `${b.kind} Ø${b.diameter}`).join(', ')}.`);
  if (table.left) warnings.push(`The table has no room for ${table.left} of its lines; all holes are in the data of this drawing (get_drawing).`);

  const title: TitleFields = {
    title: def.name,
    number: def.id,
    revision: made?.revision ?? '–',
    material: made?.material ?? '–',
    process: made ? PROCESS_LABEL[made.process] : '–',
    tolerance: made?.tolerance ? `ISO 2768-${made.tolerance}` : 'not set',
    surface: [made?.ra_um ? `Ra ${made.ra_um}` : '', made?.finish ?? ''].filter(Boolean).join(' · ') || '–',
    mass: def.mass_g !== undefined ? `${def.mass_g} g` : '–',
    quantity: String(input.quantity),
    project: input.project,
    scale: scaleName(layout.scale),
    date: input.date,
  };
  const notes = [
    made?.tolerance ? `Sizes without a tolerance of their own: ISO 2768-${made.tolerance} (${TOLERANCE_CLASS_LABEL[made.tolerance]}).` : 'No general tolerance is set: sizes without a tolerance of their own are not controlled.',
    ...(made?.ra_um || made?.finish ? [`Surfaces${made.ra_um ? ` Ra ${made.ra_um} µm` : ''}${made.finish ? `${made.ra_um ? ',' : ''} ${made.finish}` : ''}, unless stated at the feature.`] : []),
    ...(made?.stock ? [`Cut from ${stockText(made.stock)}.`] : []),
    ...(groups.some((g) => g.thread) ? ['Threaded holes are modelled at their nominal diameter: drill the tap drill given in the table, then cut the thread.'] : []),
    ...(made?.note ? [made.note] : []),
    'Radii, chamfers and outlines are not dimensioned here: take every size not shown from the solid (STEP).',
    ...warnings,
  ];
  // How it is made: its route, each step with the tags of the holes it works on. With one, the notes share their room with it.
  const route = (made?.steps ?? []).map((s, i) => ({ step: i + 1, op: s.op, label: MAKING_OP[s.op].label, ...(stepNote(made!, i) ? { note: stepNote(made!, i) } : {}), holes: groups.filter((g) => g.made_by?.step === i + 1).map((g) => g.tag) }));
  const middle = (NOTES.x0 + NOTES.x1) / 2;
  if (route.length) marks.push(...noteMarks(notes, 'NOTES', NOTES.x0, middle - 3), ...noteMarks(route.map((r) => `${r.label}${r.holes.length ? ` ${r.holes.join(', ')}` : ''}${r.note ? ` — ${r.note}` : ''}`), 'HOW IT IS MADE', middle + 1, NOTES.x1));
  else marks.push(...noteMarks(notes));
  marks.push(...titleBlock(title, projection));

  const data: DrawingData = {
    module: def.id,
    name: def.name,
    sheet: SHEET.name,
    scale: title.scale,
    projection,
    title,
    views: [main, plan, side, section].map((view) => ({ id: view.request.id, seen_from: view.request.out, scale: title.scale, ...(view.request.cutAt !== undefined ? { cut_at: view.request.cutAt } : {}) })).concat([{ id: 'iso', seen_from: iso.out, scale: isoScale < layout.scale ? 'not to scale' : title.scale }]),
    dimensions,
    holes: groups.map((g) => ({ ...g, callout: describeGroup(g) })),
    ...(made?.stock ? { stock: stockText(made.stock) } : {}),
    route,
    notes,
    warnings,
  };
  return { sheet: { width: SHEET.width, height: SHEET.height, marks }, data };
}
