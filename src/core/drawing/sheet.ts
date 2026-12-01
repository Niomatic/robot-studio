import { MAKING_OP, stepNote, stockText } from '../making';
import { PROCESS_LABEL, type Bounds, type MakingOp, type ModuleDef, type Projection, type Vec2, type Vec3 } from '../types';
import { annotate, type AutoAnnotation } from './annotate';
import { describeTolerance, unmatched, type Bore } from './bores';
import { designTolerances, drawingBores } from './featureThreads';
import { arrow, centreCross, TEXT } from './dimension';
import { hatchLines, loopOf } from './hatch';
import { describeGroup, holeGroups, type HoleGroup } from './holes';
import { drawItems, type DrawnItem } from './items';
import { layoutViews, paperOf, scaleName, type Paper, type PaperName } from './layout';
import { cross, dot, place, unit3, type Placed } from './placed';
import type { DrawingSetup, FlatView } from './setup';
import { fitText } from './text';
import { frame as sheetFrame, notes as noteMarks, titleBlock, type TitleFields } from './titleBlock';
import { generalTolerance, TOLERANCE_CLASS_LABEL, type Limits } from './tolerance';
import type { Curve2, DrawingGeometry, Mark, Sheet, Stroke, ViewLines, ViewRequest } from './types';
import { extent, type Frame, type ViewId } from './views';

/**
 * A manufacturing drawing of one made part, put together from what the kernel measured, what the part says about how
 * it is made, and what a person or an agent laid over it (brief 211): the views in their places, every size measured
 * from a datum — ordinates to each step and hole, call-outs, radii, chamfers —, a section, the hole table where there
 * are many holes, the title block, and the dimensions, notes and lines added by hand. Pure: the same input always
 * gives the same sheet.
 */

export interface DrawingInput {
  def: Pick<ModuleDef, 'id' | 'name' | 'mass_g' | 'manufacturing' | 'solid'> & Partial<Pick<ModuleDef, 'specs'>>;
  bounds: Bounds;
  frame: Frame;
  projection: Projection;
  /** The views that were asked of the kernel, and what it answered. */
  views: (ViewRequest & { id: ViewId })[];
  geometry: DrawingGeometry;
  /** The solid's flat faces: a point in each and its outward normal — what steps the part. */
  planes?: { center: Vec3; normal: Vec3 }[];
  project: string;
  /** How many of this part the robot has. */
  quantity: number;
  date: string;
}

/** A view as it stands on the sheet: how a point of its plane lands there. */
export interface PlacedView {
  id: ViewId;
  seen_from: Vec3;
  scale: string;
  cut_at?: number;
  /** Its lower-left corner on the sheet, and the part's corner in its plane that lands there. */
  at: Vec2;
  corner: Vec2;
  /** The part's extent in its plane, mm. */
  size: Vec2;
  /** The part's own directions that are its right and its up. */
  right: Vec3;
  up: Vec3;
  /** Sheet mm per mm of the part. */
  factor: number;
}

/** The drawing as data: what an agent reads instead of looking at the sheet. */
export interface DrawingData {
  module: string;
  name: string;
  sheet: PaperName;
  scale: string;
  projection: Projection;
  title: TitleFields;
  views: PlacedView[];
  /** Views left out by the setup. */
  hidden_views: ViewId[];
  /** Overall sizes, each with what it may deviate by under the general tolerance. */
  dimensions: { view: string; what: string; value: number; limits: Limits | null; basis: string | null }[];
  /** Holes dimensioned on the views (ordinates and call-outs), or listed in the table. */
  holes_shown: 'dimensioned' | 'table';
  holes: (HoleGroup & { callout: string })[];
  /** The dimensions the drawing gives itself, by key: ordinates, call-outs, radii, chamfers, sizes. */
  annotations: Omit<AutoAnnotation, 'marks'>[];
  /** What a person or an agent added, with what each dimension measures. */
  items: Omit<DrawnItem, 'marks'>[];
  /** What it is cut from, in words; absent when it does not say. */
  stock?: string;
  /** How it is made, step by step, each with the holes (their tags) it works on; empty when it does not say. */
  route: { step: number; op: MakingOp; label: string; note?: string; holes: string[] }[];
  notes: string[];
  /** What this sheet could not show or apply. */
  warnings: string[];
  /** What the drawing's own dimensions leave to the 3D model — faces at an angle: where a dimension added by hand may be wanted. */
  coverage: string[];
}

/** What a view shows, in its own plane: what an editor snaps to. */
export type ViewCurves = Partial<Record<FlatView, { visible: Curve2[]; hidden: Curve2[]; cut?: Curve2[][] }>>;

function drawn(curve: Curve2, view: Placed, stroke: Stroke, owner: string): Mark {
  if (curve.kind === 'line') return { kind: 'line', a: view.onSheet(curve.a), b: view.onSheet(curve.b), stroke, owner };
  if (curve.kind === 'arc') return { kind: 'arc', c: view.onSheet(curve.c), r: curve.r * view.scale, from: curve.from, to: curve.to, stroke, owner };
  return { kind: 'poly', points: curve.points.map(view.onSheet), stroke, owner };
}

/** The same curve whichever way round it was found: a hidden edge that lies under a visible one is not drawn twice. */
function sameAs(curve: Curve2): string {
  const p = (v: Vec2) => `${v[0].toFixed(3)},${v[1].toFixed(3)}`;
  if (curve.kind === 'line') return ['l', ...[p(curve.a), p(curve.b)].sort()].join(' ');
  if (curve.kind === 'arc') return ['a', p(curve.c), curve.r.toFixed(3), curve.from.toFixed(2), curve.to.toFixed(2)].join(' ');
  return ['p', ...[p(curve.points[0]), p(curve.points[curve.points.length - 1])].sort(), curve.points.length].join(' ');
}

function outline(view: Placed): Mark[] {
  const owner = `view:${view.id}`;
  const seen = new Set(view.lines.visible.map(sameAs));
  return [...view.lines.hidden.filter((c) => !seen.has(sameAs(c))).map((c) => drawn(c, view, 'hidden', owner)), ...view.lines.visible.map((c) => drawn(c, view, 'visible', owner))];
}

/** Centre lines of the bores that lie in the plane of a view (`inPlane` narrows them further), reaching 2 mm past each end. */
function axes(view: Placed, bores: Bore[], inPlane: (b: Bore) => boolean = () => true): Mark[] {
  return bores
    .filter((b) => Math.abs(dot(b.axis, unit3(view.request.out))) < 1e-6 && inPlane(b))
    .map((b): Mark => {
      const end = (k: number): Vec3 => [b.center[0] + b.axis[0] * k, b.center[1] + b.axis[1] * k, b.center[2] + b.axis[2] * k];
      const reach = b.length / 2 + 2 / view.scale;
      return { kind: 'line', a: view.ofPart(end(-reach)), b: view.ofPart(end(reach)), stroke: 'centre', owner: `view:${view.id}` };
    });
}

/**
 * The holes a view shows as circles: a centre cross each and a tag where it tells one hole from another, and the datum
 * corner their places are measured from — named "0" where no ordinate says so already.
 */
function tags(view: Placed, groups: HoleGroup[], named: boolean, single: boolean): Mark[] {
  const owner = `view:${view.id}`;
  const corner: Vec2 = [view.box.x0, view.box.y0];
  const marks: Mark[] = [{ kind: 'arc', c: corner, r: 0.9, from: 0, to: 360, stroke: 'thin', owner }, ...(named ? [] : [{ kind: 'text', at: [corner[0] - 1.6, corner[1] - 3.4], text: '0', size: 2.2, anchor: 'end', owner } as Mark])];
  // Two holes on one axis (a screw hole over a bearing seat) share a centre: each further tag goes to the next corner round it.
  const sharing = new Map<string, number>();
  for (const group of groups.filter((g) => g.view === view.id)) {
    const r = (group.diameter / 2) * view.scale;
    for (const hole of group.places) {
      const c = view.ofPart(hole.center);
      const spot = `${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
      const nth = sharing.get(spot) ?? 0;
      sharing.set(spot, nth + 1);
      const [dx, dy] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][nth % 4];
      const reach = r * 0.71 + 0.6;
      marks.push(...(nth ? [] : centreCross(c, r).map((m) => ({ ...m, owner }))));
      // A group's one hole is named by its call-out.
      if (!single || group.places.length > 1) marks.push({ kind: 'text', at: [c[0] + dx * reach, c[1] + dy * reach - (dy < 0 ? 1.6 : 0)], text: hole.tag, size: 2, ...(dx < 0 ? { anchor: 'end' as const } : {}), owner });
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
  return marks.map((m) => ({ ...m, owner: 'view:section' }));
}

/**
 * The table of holes and bosses, standing on the foot of the right-hand column: a line for each group, a line for each
 * place — in one column while they are few, in two after that. `top` is where it ends, `left` how many lines found no room.
 */
function holeTable(groups: HoleGroup[], paper: Paper): { marks: Mark[]; left: number; top: number } {
  const COLUMN = paper.column;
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
    else marks.push({ kind: 'text', at: [x + 2, y], text: line.hole.tag, size }, { kind: 'text', at: [x + 26, y], text: String(Math.round(line.hole.x * 100) / 100), size, anchor: 'end' }, { kind: 'text', at: [x + 42, y], text: String(Math.round(line.hole.y * 100) / 100), size, anchor: 'end' });
  }
  return { marks: marks.map((m) => ({ ...m, owner: 'auto:table' })), left: lines.length - shown.length, top };
}

/** Holes are dimensioned on the views while they are few enough to read there; many go to a table (ISO 129-1 allows both). */
const fewHoles = (groups: HoleGroup[]) => groups.length <= 6 && groups.reduce((n, g) => n + g.places.length, 0) <= 16;

export function composeDrawing(input: DrawingInput & { setup?: DrawingSetup }): { sheet: Sheet; data: DrawingData; curves: ViewCurves } {
  const { def, bounds, frame, projection, geometry } = input;
  const made = def.manufacturing;
  const setup = input.setup ?? made?.drawing;
  const paper = paperOf(setup?.paper);
  const off = new Set<ViewId>(setup?.hide ?? []);
  const size = [frame.u, frame.v, frame.w].map((axis) => extent(bounds, axis)[1] - extent(bounds, axis)[0]) as [number, number, number];
  const layout = layoutViews(size, projection, paper, setup?.scale);
  const request = (id: ViewId) => input.views.find((v) => v.id === id)!;
  const answer = (id: ViewId): ViewLines => geometry.views.find((v) => v.id === id) ?? { id, visible: [], hidden: [], error: 'the kernel returned no such view' };
  const flat = (id: Exclude<ViewId, 'iso'>): Placed => {
    const r = request(id);
    const up = cross(r.out, r.right);
    const [ur, uu] = [extent(bounds, r.right), extent(bounds, up)];
    return place(id, r, answer(id), [ur[0], uu[0]], [ur[1] - ur[0], uu[1] - uu[0]], setup?.at?.[id] ?? layout.at[id], layout.scale);
  };
  const main = flat('main');
  const plan = off.has('plan') ? undefined : flat('plan');
  const side = off.has('side') ? undefined : flat('side');
  const section = off.has('section') ? undefined : flat('section');
  const bores = drawingBores(geometry.cylinders, def.solid?.features);
  const tolerances = designTolerances(def);
  const { groups, oblique } = holeGroups(bores, [main, flat('plan'), flat('side')].map((v) => v.request), bounds, made, tolerances);
  const holesOnViews = setup?.holes ? setup.holes === 'dimensioned' : fewHoles(groups);
  const marks: Mark[] = sheetFrame(paper).map((m) => ({ ...m, owner: 'sheet' }));
  const warnings: string[] = [];

  // Every size from a datum, the call-outs, radii and chamfers — the drawing's own dimensions.
  const obstacles = [...(section ? [{ ...section.box, y1: section.box.y1 + 6 }] : []), ...(off.has('iso') ? [] : [paper.column])];
  const annotations = annotate({ views: { main, ...(plan ? { plan } : {}), ...(side ? { side } : {}) }, bounds, planes: input.planes ?? [], groups, holesOnViews, setup, area: { x0: paper.frame.x0 + 2, y0: paper.notes.y1 + 3, x1: paper.column.x1, y1: paper.frame.y1 - 2 }, obstacles });
  const ordinated = new Set(annotations.filter((a) => a.kind === 'ordinates' && !a.hidden).map((a) => a.view));
  for (const view of [main, plan, side]) if (view) marks.push(...outline(view), ...axes(view, bores), ...tags(view, groups, ordinated.has(view.id as FlatView), holesOnViews));
  for (const g of groups) if ((g.view === 'plan' && !plan) || (g.view === 'side' && !side)) warnings.push(`Holes ${g.tag} are seen as circles only on the ${g.view} view, which is left out: they are in the data of this drawing, not on the sheet.`);

  // The section: what the cut left, the cut faces hatched, and the axes of the holes the plane goes through.
  if (section) {
    const cutAt = section.request.cutAt!;
    if (section.lines.error) warnings.push(`Section A–A is not drawn: ${section.lines.error}.`);
    else {
      const loops = (section.lines.cut ?? []).map((wire) => loopOf(wire).map(section.onSheet));
      marks.push(...outline(section), ...hatchLines(loops, 2.2).map(([a, b]): Mark => ({ kind: 'line', a, b, stroke: 'thin', owner: 'view:section' })), ...axes(section, bores, (b) => Math.abs(dot(b.center, section.request.out) - cutAt) < 1e-3));
      marks.push({ kind: 'text', at: [(section.box.x0 + section.box.x1) / 2, section.box.y1 + 3], text: 'A–A', size: 3.5, bold: true, anchor: 'middle', owner: 'view:section' });
      marks.push(...cuttingLine(main.box.x0, main.box.x1 - main.box.x0, main.box.y0 + (cutAt - extent(bounds, frame.v)[0]) * layout.scale));
    }
  }

  for (const a of annotations) marks.push(...a.marks.map((m) => ({ ...m, owner: `auto:${a.key}` })));
  const general = (value: number) => (made?.tolerance ? generalTolerance(made.tolerance, value) : null);
  const dimensions = (['width', 'height', 'depth'] as const).map((what, i) => {
    const pm = general(size[i]);
    return { view: i < 2 ? 'main' : 'plan', what, value: Math.round(size[i] * 1000) / 1000, limits: pm !== null ? { upper: pm, lower: -pm } : null, basis: pm !== null ? `ISO 2768-${made!.tolerance}` : null };
  });

  const table = holesOnViews ? { marks: [], left: 0, top: paper.column.y0 } : holeTable(groups, paper);
  marks.push(...table.marks);

  // The isometric view is a picture: at the scale of the sheet when that fits above the table, as large as fits otherwise.
  const COLUMN = paper.column;
  const iso = request('iso');
  let isoScale = layout.scale;
  let isoPlace: { at: Vec2; size: Vec2 } = { at: [0, 0], size: [0, 0] };
  if (!off.has('iso')) {
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [i & 1 ? bounds.max[0] : bounds.min[0], i & 2 ? bounds.max[1] : bounds.min[1], i & 4 ? bounds.max[2] : bounds.min[2]]);
    const flatIso = place('iso', iso, answer('iso'), [0, 0], [0, 0], [0, 0], 1);
    const spread = [0, 1].map((k) => corners.map((c) => flatIso.ofPart(c)[k]));
    const isoSize: Vec2 = [Math.max(...spread[0]) - Math.min(...spread[0]), Math.max(...spread[1]) - Math.min(...spread[1])];
    const isoFoot = table.top + 12;
    const isoRoom: Vec2 = [COLUMN.x1 - COLUMN.x0, COLUMN.y1 - isoFoot];
    isoScale = Math.min(layout.scale, isoRoom[0] / isoSize[0], isoRoom[1] / isoSize[1]);
    const isoAt: Vec2 = setup?.at?.iso ?? [COLUMN.x0 + (isoRoom[0] - isoSize[0] * isoScale) / 2, isoFoot + (isoRoom[1] - isoSize[1] * isoScale) / 2];
    const isoView = place('iso', iso, answer('iso'), [Math.min(...spread[0]), Math.min(...spread[1])], isoSize, isoAt, isoScale);
    isoPlace = { at: isoAt, size: isoSize };
    marks.push(...outline(isoView));
    if (isoScale < layout.scale) marks.push({ kind: 'text', at: [isoAt[0] + (isoSize[0] * isoScale) / 2, isoAt[1] - 6], text: '(not to scale)', size: TEXT, anchor: 'middle', owner: 'view:iso' });
  }

  // What a person or an agent added.
  const views: Partial<Record<FlatView, Placed>> = { main, ...(plan ? { plan } : {}), ...(side ? { side } : {}), ...(section ? { section } : {}) };
  const items = drawItems(setup?.items ?? [], views);
  for (const it of items) marks.push(...it.marks);
  for (const it of items) {
    if (it.missing) warnings.push(`${it.item.id} is not drawn: ${it.missing}.`);
    else if (it.dangling) warnings.push(`${it.item.id} no longer meets the part where it was put — the part changed under it. Check it, then move it or remove it.`);
  }

  for (const view of [main, plan, side, off.has('iso') ? undefined : { lines: answer('iso') }]) if (view?.lines.error) warnings.push(`A view is not drawn: ${view.lines.error}.`);
  const stray = unmatched(bores, tolerances);
  for (const t of stray) warnings.push(`A tolerance applies to nothing: no ${describeTolerance(t)} was found on the part.`);
  if (oblique.length) warnings.push(`${oblique.length} round ${oblique.length === 1 ? 'face is' : 'faces are'} square to no view and not dimensioned: ${oblique.map((b) => `${b.kind} Ø${b.diameter}`).join(', ')}. Add a view or a dimension by hand.`);
  // What the drawing's own dimensions leave to the solid: faces at an angle. Not a fault — said, so that whoever draws it can add an angle.
  const coverage: string[] = [];
  const axesOf = [frame.u, frame.v, frame.w];
  const along = (n: Vec3) => axesOf.some((axis) => Math.abs(dot(n, axis)) > 0.999);
  const square = (n: Vec3) => axesOf.filter((axis) => Math.abs(dot(n, axis)) < 1e-3).length;
  const inclined = (input.planes ?? []).filter((p) => !along(p.normal) && square(p.normal) === 1);
  const leaning = (input.planes ?? []).filter((p) => !along(p.normal) && square(p.normal) === 0);
  if (inclined.length) coverage.push(`${inclined.length} flat ${inclined.length === 1 ? 'face is' : 'faces are'} at an angle, seen edge on in one view: the drawing gives ${inclined.length === 1 ? 'its ends' : 'their ends'}, not ${inclined.length === 1 ? 'its angle' : 'their angles'} — add an angle dimension where the angle matters.`);
  if (leaning.length) coverage.push(`${leaning.length} flat ${leaning.length === 1 ? 'face leans' : 'faces lean'} to every view (a compound angle): taken from the 3D model.`);
  if (table.left) warnings.push(`The table has no room for ${table.left} of its lines; all holes are in the data of this drawing (get_drawing).`);

  const title: TitleFields = {
    title: def.name,
    // A made part's own part number when it has one; its module id otherwise.
    number: typeof def.specs?.part_number === 'string' && def.specs.part_number.trim() ? def.specs.part_number.trim() : def.id,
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
    drawn: setup?.title?.drawn ?? '–',
  };
  const notes = [
    made?.tolerance ? `Sizes without a tolerance of their own: ISO 2768-${made.tolerance} (${TOLERANCE_CLASS_LABEL[made.tolerance]}).` : 'No general tolerance is set: sizes without a tolerance of their own are not controlled.',
    ...(made?.ra_um || made?.finish ? [`Surfaces${made.ra_um ? ` Ra ${made.ra_um} µm` : ''}${made.finish ? `${made.ra_um ? ',' : ''} ${made.finish}` : ''}, unless stated at the feature.`] : []),
    ...(made?.stock ? [`Cut from ${stockText(made.stock)}.`] : []),
    ...(groups.some((g) => g.thread && g.kind === 'hole') ? ['Internal threads: drill the tap diameter shown in the table, then tap to the specified depth.'] : []),
    ...(groups.some((g) => g.thread && g.kind === 'shaft') ? ['External threads: cut to the designated size and length on the shaft.'] : []),
    ...(made?.note ? [made.note] : []),
    'Positions are measured from corner 0 of each view. Any size not shown is taken from the 3D model (STEP), which governs.',
    ...warnings,
  ];
  // How it is made: its route, each step with the tags of the holes it works on. With one, the notes share their room with it.
  const route = (made?.steps ?? []).map((s, i) => ({ step: i + 1, op: s.op, label: MAKING_OP[s.op].label, ...(stepNote(made!, i) ? { note: stepNote(made!, i) } : {}), holes: groups.filter((g) => g.made_by?.step === i + 1).map((g) => g.tag) }));
  const NOTES = paper.notes;
  const middle = (NOTES.x0 + NOTES.x1) / 2;
  const sheetOwned = (list: Mark[]) => list.map((m) => ({ ...m, owner: 'sheet' }));
  if (route.length) marks.push(...sheetOwned([...noteMarks(notes, 'NOTES', NOTES.x0, middle - 3, paper), ...noteMarks(route.map((r) => `${r.label}${r.holes.length ? ` ${r.holes.join(', ')}` : ''}${r.note ? ` — ${r.note}` : ''}`), 'HOW IT IS MADE', middle + 1, NOTES.x1, paper)]));
  else marks.push(...sheetOwned(noteMarks(notes, 'NOTES', NOTES.x0, NOTES.x1, paper)));
  marks.push(...sheetOwned(titleBlock(title, projection, paper)));

  const placedOf = (view: Placed): PlacedView => ({ id: view.id, seen_from: view.request.out, scale: title.scale, ...(view.request.cutAt !== undefined ? { cut_at: view.request.cutAt } : {}), at: view.at, corner: view.corner, size: view.size, right: view.right, up: view.up, factor: view.scale });
  const curves: ViewCurves = Object.fromEntries(Object.entries(views).map(([id, v]) => [id, { visible: v.lines.visible, hidden: v.lines.hidden, ...(v.lines.cut ? { cut: v.lines.cut } : {}) }]));
  const data: DrawingData = {
    module: def.id,
    name: def.name,
    sheet: paper.name,
    scale: title.scale,
    projection,
    title,
    views: Object.values(views).map(placedOf),
    hidden_views: [...off],
    dimensions,
    holes_shown: holesOnViews ? 'dimensioned' : 'table',
    holes: groups.map((g) => ({ ...g, callout: describeGroup(g) })),
    annotations: annotations.map(({ marks: _m, ...a }) => a),
    items: items.map(({ marks: _m, ...i }) => i),
    ...(made?.stock ? { stock: stockText(made.stock) } : {}),
    route,
    notes,
    warnings,
    coverage,
  };
  if (!off.has('iso')) data.views.push({ id: 'iso', seen_from: iso.out, scale: isoScale < layout.scale ? 'not to scale' : title.scale, at: isoPlace.at, corner: [0, 0], size: isoPlace.size, right: iso.right, up: cross(iso.out, iso.right), factor: isoScale });
  return { sheet: { width: paper.width, height: paper.height, marks }, data, curves };
}
