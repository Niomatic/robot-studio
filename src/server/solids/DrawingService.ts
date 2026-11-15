import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { boresOf, unmatched } from '@core/drawing/bores';
import { marksDxf } from '@core/drawing/dxf';
import { notFlat, outlineDxf } from '@core/drawing/outline';
import { sheetPdf } from '@core/drawing/pdf';
import { composeDrawing, type DrawingData } from '@core/drawing/sheet';
import { sheetSvg } from '@core/drawing/svg';
import type { DrawingGeometry, Sheet, ViewRequest } from '@core/drawing/types';
import { extent, mainFrame, sectionAt, viewRequests } from '@core/drawing/views';
import type { FeatureRef, FeatureTolerance, ModuleDef } from '@core/types';
import type { KernelApi } from '../kernel/Kernel';
import type { ProjectStore } from '../store';
import { slug, type SolidService } from './SolidService';

export type DrawingFormat = 'svg' | 'pdf' | 'dxf';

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
    const key = JSON.stringify([def.solid.features, views]);
    let known = this.measured.get(key);
    if (!known) {
      if (this.measured.size >= KEPT) this.measured.clear();
      known = this.kernel.drawing(def.solid.features, this.solids.assetsFor(def.solid.features), views);
      this.measured.set(key, known);
      known.catch(() => this.measured.delete(key));
    }
    return known;
  }

  /** The sheet of a part, and the same drawing as data. */
  async drawing(moduleId: string): Promise<{ sheet: Sheet; data: DrawingData }> {
    const def = this.solid(moduleId);
    const { derived, topology } = await this.solids.geometry(moduleId);
    const frame = mainFrame(derived.bounds, topology);
    const projection = this.store.project.projection ?? 'first';
    const views = viewRequests(frame, projection, sectionAt(frame, derived.bounds, topology, def.manufacturing?.tolerances));
    return composeDrawing({
      def,
      bounds: derived.bounds,
      frame,
      projection,
      views,
      geometry: await this.measure(def, views),
      project: this.store.project.name,
      quantity: this.store.project.parts.filter((p) => p.moduleId === moduleId).length,
      date: new Date().toISOString().slice(0, 10),
    });
  }

  /** The feature tolerances of a part that find nothing on its solid to apply to. */
  async strayTolerances(def: ModuleDef): Promise<FeatureTolerance[]> {
    const tolerances = def.manufacturing?.tolerances;
    if (!tolerances?.length || !def.solid) return [];
    const { cylinders } = await this.measure(def as ModuleDef & { solid: NonNullable<ModuleDef['solid']> }, []);
    return unmatched(boresOf(cylinders), tolerances);
  }

  /** The holes and shafts the steps of a part's route name that its solid does not have: each with its step, counted from 1. */
  async strayStepRefs(def: ModuleDef): Promise<{ step: number; ref: FeatureRef }[]> {
    const named = (def.manufacturing?.steps ?? []).flatMap((s, i) => (s.on ?? []).map((ref) => ({ step: i + 1, ref })));
    if (!named.length || !def.solid) return [];
    const { cylinders } = await this.measure(def as ModuleDef & { solid: NonNullable<ModuleDef['solid']> }, []);
    const stray = new Set(unmatched(boresOf(cylinders), named.map((n) => n.ref)));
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
   * Writes the outline a flat part is cut by, as DXF at 1 : 1: the section half-way through
   * its thickness. A part that is more than its outline (a step, a chamfer) is still
   * written, with a warning that says what the outline leaves out.
   */
  async outline(moduleId: string, file?: string): Promise<{ module: string; path: string; bytes: number; thickness_mm: number; outlines: number; warning?: string }> {
    const def = this.solid(moduleId);
    const { derived, topology } = await this.solids.geometry(moduleId);
    // A sheet part is cut across its thinnest side, whichever way its holes run.
    const frame = mainFrame(derived.bounds);
    const span = extent(derived.bounds, frame.w);
    const { views } = await this.measure(def, [{ id: 'outline', out: frame.w, right: frame.u, hidden: false, cutAt: (span[0] + span[1]) / 2 }]);
    const loops = views[0].cut ?? [];
    if (views[0].error || !loops.length) throw new Error(`No outline could be cut from ${def.name}: ${views[0].error ?? 'the plane half-way through it met no material'}.`);
    const text = outlineDxf(loops);
    const path = file ?? join(this.solids.exportsDir, `${slug(def.name)}-outline.dxf`);
    writeFileSync(path, text);
    const why = notFlat(topology, frame.w, span);
    return { module: moduleId, path, bytes: Buffer.byteLength(text), thickness_mm: Math.round((span[1] - span[0]) * 1000) / 1000, outlines: loops.length, ...(why ? { warning: `${def.name} is not only its outline: ${why}. The file holds the section half-way through its ${Math.round((span[1] - span[0]) * 100) / 100} mm.` } : {}) };
  }
}
