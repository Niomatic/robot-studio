import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unmatched } from '@core/drawing/bores';
import { conventionalThreads, designTolerances, drawingBores } from '@core/drawing/featureThreads';
import { marksDxf } from '@core/drawing/dxf';
import { notFlat, outlineDxf, outlineSvg } from '@core/drawing/outline';
import { sheetPdf } from '@core/drawing/pdf';
import { measureItem } from '@core/drawing/items';
import { FLAT_VIEWS, type DrawingItem, type FlatView } from '@core/drawing/setup';
import { composeDrawing, type DrawingData, type PlacedView, type ViewCurves } from '@core/drawing/sheet';
import { nearestCircle, nearestSnap, snapPoints } from '@core/drawing/snap';
import { sheetSvg } from '@core/drawing/svg';
import type { DrawingGeometry, Sheet, ViewRequest } from '@core/drawing/types';
import { extent, mainFrame, sectionAt, viewRequests } from '@core/drawing/views';
import { manufacturingProcesses, outlineUnavailable } from '@core/makingProcesses';
import type { FeatureRef, FeatureTolerance, ModuleDef, Vec2, Vec3 } from '@core/types';
import type { KernelApi } from '../kernel/Kernel';
import type { ProjectStore } from '../store';
import { slug, type SolidService } from './SolidService';

export type DrawingFormat = 'svg' | 'pdf' | 'dxf';

/** A point of a view as an agent names it: the view's datum corner, a hole by its tag, or mm from the datum corner (snapped to the geometry within 1 mm). */
export type PointRef = 'datum' | { hole: string } | [number, number];

/** A dimension an agent asks for, by what it measures (brief 211). */
export interface DimensionSpec {
  view: FlatView;
  kind: 'distance' | 'diameter' | 'radius' | 'angle';
  from?: PointRef;
  to?: PointRef;
  along?: 'x' | 'y' | 'aligned';
  circle?: PointRef;
  vertex?: PointRef;
  a?: PointRef;
  b?: PointRef;
  offset?: number;
  leader?: Vec2;
  id?: string;
  text?: string;
  prefix?: string;
  upper?: number;
  lower?: number;
  fit?: string;
  reference?: boolean;
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round3 = (n: number) => Math.round(n * 1000) / 1000 || 0;

const KEPT = 64;

/**
 * Manufacturing drawings of solid parts. A drawing is derived, like a mesh: the kernel
 * projects the views of the solid, the pure core lays out the sheet from them and from the
 * part's manufacturing data, and this service writes it as a file. Nothing of it is stored
 * in the project.
 */
export class DrawingService {
  /** What the kernel measured, by solid and views: the part of a drawing that takes time. */
  private measured = new Map<string, Promise<DrawingGeometry>>();

  constructor(private store: ProjectStore, private kernel: KernelApi, private solids: SolidService) {}

  private solid(moduleId: string): ModuleDef & { solid: NonNullable<ModuleDef['solid']> } {
    const def = this.store.lookup(moduleId);
    if (!def) throw new Error(`Module "${moduleId}" does not exist.`);
    if (def.manufacturing?.process === 'pcb') throw new Error(`${def.name} is a PCB substrate. Use PCB → Manufacture (export_kicad_fabrication) for copper, plated/nonplated drills and fabrication tolerances; a mechanical projection is not its manufacturing specification.`);
    if (!def.solid) throw new Error(`${def.name} is drawn from simple shapes, not from solid features, so there is nothing exact to draw. Parts made with create_solid_part, the parametric templates or import_step have drawings.`);
    return def as ModuleDef & { solid: NonNullable<ModuleDef['solid']> };
  }

  private measure(def: ModuleDef & { solid: NonNullable<ModuleDef['solid']> }, views: ViewRequest[]): Promise<DrawingGeometry> {
    // The shop drawing uses a conventional, dimensioned thread. A cutting outline is always an exact section.
    const original = def.solid.features;
    const features = views.some((v) => v.id === 'outline') ? original : conventionalThreads(original);
    const key = JSON.stringify([original, views]);
    let known = this.measured.get(key);
    if (!known) {
      if (this.measured.size >= KEPT) this.measured.clear();
      const assets = this.solids.assetsFor(original);
      known = this.kernel.drawing(features, assets, views);
      // A later feature can explicitly depend on a helical edge.
      if (features !== original) known = known.catch(() => this.kernel.drawing(original, assets, views));
      this.measured.set(key, known);
      known.catch(() => this.measured.delete(key));
    }
    return known;
  }

  /** The sheet of a part, the same drawing as data, and what each view shows in its own plane (what an editor snaps to). */
  async drawing(moduleId: string): Promise<{ sheet: Sheet; data: DrawingData; curves: ViewCurves }> {
    const def = this.solid(moduleId);
    const { derived, topology } = await this.solids.geometry(moduleId);
    const frame = mainFrame(derived.bounds, topology);
    const projection = this.store.project.projection ?? 'first';
    const tolerances = designTolerances(def);
    const views = viewRequests(frame, projection, sectionAt(frame, derived.bounds, topology, tolerances));
    return composeDrawing({
      def,
      bounds: derived.bounds,
      frame,
      projection,
      views,
      geometry: await this.measure(def, views),
      planes: topology.faces.filter((f) => f.kind === 'plane').map((f) => ({ center: f.center, normal: f.axis })),
      project: this.store.project.name,
      quantity: this.store.project.parts.filter((p) => p.moduleId === moduleId).length,
      date: new Date().toISOString().slice(0, 10),
    });
  }

  /**
   * The points of each view a dimension can stand on, as mm from the view's datum corner — what an agent names a point
   * of a view by (brief 211). At most `most` per view.
   */
  async points(moduleId: string, most = 300): Promise<Partial<Record<FlatView, { x: number; y: number; kind: string }[]>>> {
    const { data, curves } = await this.drawing(moduleId);
    return Object.fromEntries(
      data.views
        .filter((v): v is PlacedView & { id: FlatView } => (FLAT_VIEWS as readonly string[]).includes(v.id))
        .map((v) => {
          const c = curves[v.id]!;
          const all = snapPoints([...c.visible, ...c.hidden, ...(c.cut ?? []).flat()]).slice(0, most);
          return [v.id, all.map((s) => ({ x: round3(s.p[0] - v.corner[0]), y: round3(s.p[1] - v.corner[1]), kind: s.kind }))];
        }),
    );
  }

  /** A dimension item from what it measures, each point found on the view's geometry; the command stores it. */
  async dimensionItem(moduleId: string, spec: DimensionSpec): Promise<DrawingItem> {
    const { data, curves } = await this.drawing(moduleId);
    const view = data.views.find((v) => v.id === spec.view);
    if (!view || !(FLAT_VIEWS as readonly string[]).includes(spec.view)) throw new Error(`The ${spec.view} view is ${data.hidden_views.includes(spec.view) ? 'left out of this drawing (set_drawing_sheet "show")' : 'not a view that is measured: main, plan, side or section'}.`);
    const geo = curves[spec.view]!;
    const all = [...geo.visible, ...geo.hidden, ...(geo.cut ?? []).flat()];
    const snaps = snapPoints(all);
    const inPlane = (p: Vec3): Vec2 => [dot3(p, view.right), dot3(p, view.up)];
    const hole = (tag: string) => {
      const group = data.holes.find((g) => g.places.some((h) => h.tag === tag));
      if (!group) throw new Error(`No hole is tagged ${tag}: get_drawing lists the holes and their tags.`);
      return { group, place: group.places.find((h) => h.tag === tag)! };
    };
    const point = (ref: PointRef | undefined, what: string): Vec2 => {
      if (ref === undefined) throw new Error(`A ${spec.kind} dimension needs "${what}".`);
      if (ref === 'datum') return view.corner;
      if (!Array.isArray(ref)) return inPlane(hole(ref.hole).place.center);
      const p: Vec2 = [view.corner[0] + ref[0], view.corner[1] + ref[1]];
      const found = nearestSnap(p, snaps, 1);
      if (!found) throw new Error(`${what} [${ref.join(', ')}] meets nothing the ${spec.view} view shows within 1 mm: name a corner, an end, a centre or a hole (get_drawing with "points" lists them, as mm from the view's datum corner).`);
      return found.p;
    };
    const text = { ...(spec.id ? { id: spec.id } : {}), ...(spec.text ? { text: spec.text } : {}), ...(spec.prefix ? { prefix: spec.prefix } : {}), ...(spec.upper !== undefined ? { upper: spec.upper } : {}), ...(spec.lower !== undefined ? { lower: spec.lower } : {}), ...(spec.fit ? { fit: spec.fit } : {}), ...(spec.reference ? { reference: true } : {}) };
    // Where a dimension's line stands when it is not said: beside the part, clear of it, on the side its points are nearest.
    const top = view.corner[1] + view.size[1];
    const right = view.corner[0] + view.size[0];
    if (spec.kind === 'distance') {
      const [a, b] = [point(spec.from, 'from'), point(spec.to, 'to')];
      const along = spec.along ?? (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 'x' : 'y');
      const offset = spec.offset ?? (along === 'x' ? (top - a[1]) * view.factor + 10 : along === 'y' ? (right - a[0]) * view.factor + 10 : 10);
      return { kind: 'distance', view: spec.view, a, b, along, offset, ...text } as DrawingItem;
    }
    if (spec.kind === 'diameter' || spec.kind === 'radius') {
      const ref = spec.circle ?? spec.from;
      if (ref === undefined) throw new Error('A diameter or a radius needs "circle": a hole by its tag, or a point on or in the circle.');
      let c: Vec2;
      let r: number;
      if (ref !== 'datum' && !Array.isArray(ref)) {
        const { group, place } = hole(ref.hole);
        if (group.view !== spec.view) throw new Error(`${ref.hole} is seen as a circle on the ${group.view} view, not the ${spec.view} view.`);
        [c, r] = [inPlane(place.center), group.diameter / 2];
      } else {
        const p = ref === 'datum' ? view.corner : ([view.corner[0] + ref[0], view.corner[1] + ref[1]] as Vec2);
        const arc = nearestCircle(p, all, 2);
        if (!arc) throw new Error(`No circle or arc of the ${spec.view} view is within 2 mm of that point.`);
        [c, r] = [arc.c, arc.r];
      }
      return { kind: spec.kind, view: spec.view, c, r, leader: spec.leader ?? [r * view.factor + 10, r * view.factor + 8], ...text } as DrawingItem;
    }
    const [vertex, a, b] = [point(spec.vertex, 'vertex'), point(spec.a, 'a'), point(spec.b, 'b')];
    return { kind: 'angle', view: spec.view, vertex, a, b, radius: spec.offset ?? 14, ...text } as DrawingItem;
  }

  /** What an item measures, once stored. */
  valueOf(item: DrawingItem): number | undefined {
    const value = measureItem(item);
    return value === undefined ? undefined : round3(value);
  }

  /** The feature tolerances of a part that find nothing on its solid to apply to. */
  async strayTolerances(def: ModuleDef): Promise<FeatureTolerance[]> {
    const tolerances = designTolerances(def);
    if (!tolerances.length || !def.solid) return [];
    const { cylinders } = await this.measure(def as ModuleDef & { solid: NonNullable<ModuleDef['solid']> }, []);
    return unmatched(drawingBores(cylinders, def.solid.features), tolerances);
  }

  /** The holes and shafts the steps of a part's route name that its solid does not have: each with its step, counted from 1. */
  async strayStepRefs(def: ModuleDef): Promise<{ step: number; ref: FeatureRef }[]> {
    const named = (def.manufacturing?.steps ?? []).flatMap((s, i) => (s.on ?? []).map((ref) => ({ step: i + 1, ref })));
    if (!named.length || !def.solid) return [];
    const { cylinders } = await this.measure(def as ModuleDef & { solid: NonNullable<ModuleDef['solid']> }, []);
    const stray = new Set(unmatched(drawingBores(cylinders, def.solid.features), named.map((n) => n.ref)));
    return named.filter((n) => stray.has(n.ref));
  }

  /** The made parts the robot uses: what a full set of drawings covers. */
  madeParts(): ModuleDef[] {
    const used = new Set(this.store.project.parts.map((p) => p.moduleId));
    return this.store.project.customModules.filter((m) => m.manufacturing && m.manufacturing.process !== 'pcb' && m.solid && used.has(m.id));
  }

  /** Writes the sheet of a part as SVG, PDF or DXF. */
  async export(moduleId: string, format: DrawingFormat, file?: string): Promise<{ module: string; path: string; bytes: number; scale: string; warnings: string[] }> {
    const { sheet, data } = await this.drawing(moduleId);
    const bytes = format === 'svg' ? Buffer.from(sheetSvg(sheet)) : format === 'pdf' ? sheetPdf(sheet, `${data.name} — ${data.module}`) : Buffer.from(marksDxf(sheet.marks));
    const path = file ?? join(this.solids.exportsDir, `${slug(data.name)}-drawing.${format}`);
    writeFileSync(path, bytes);
    return { module: moduleId, path, bytes: bytes.byteLength, scale: data.scale, warnings: data.warnings };
  }

  /**
   * Writes the outline a flat part is cut by, as DXF or SVG at 1 : 1: the section half-way through
   * its thickness. A non-sheet solid may be sectioned with a warning about the geometry left out.
   */
  async outline(moduleId: string, file?: string, format: 'dxf' | 'svg' = 'dxf'): Promise<{ module: string; path: string; bytes: number; thickness_mm: number; outlines: number; warning?: string }> {
    const def = this.solid(moduleId);
    const unavailable = outlineUnavailable(def.manufacturing);
    if (unavailable) throw new Error(`${def.name}: ${unavailable}`);
    const { derived, topology } = await this.solids.geometry(moduleId);
    // A sheet part is cut across its thinnest side, whichever way its holes run.
    const frame = mainFrame(derived.bounds);
    const span = extent(derived.bounds, frame.w);
    const why = notFlat(topology, frame.w, span);
    const processes = manufacturingProcesses(def.manufacturing);
    if (why && (processes.includes('laser-cut') || processes.includes('sheet-metal')))
      throw new Error(`${def.name} needs a flat sheet profile for its cutting outline: ${why}.`);
    const { views } = await this.measure(def, [{ id: 'outline', out: frame.w, right: frame.u, hidden: false, cutAt: (span[0] + span[1]) / 2 }]);
    const loops = views[0].cut ?? [];
    if (views[0].error || !loops.length) throw new Error(`No outline could be cut from ${def.name}: ${views[0].error ?? 'the plane half-way through it met no material'}.`);
    const text = format === 'svg' ? outlineSvg(loops) : outlineDxf(loops);
    const path = file ?? join(this.solids.exportsDir, `${slug(def.name)}-outline.${format}`);
    writeFileSync(path, text);
    return { module: moduleId, path, bytes: Buffer.byteLength(text), thickness_mm: Math.round((span[1] - span[0]) * 1000) / 1000, outlines: loops.length, ...(why ? { warning: `${def.name} is not only its outline: ${why}. The file holds the section half-way through its ${Math.round((span[1] - span[0]) * 100) / 100} mm.` } : {}) };
  }
}
