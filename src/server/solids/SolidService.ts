import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { normalizeModule } from '@core/project';
import { normalizeFeatures, stepAssets, type Feature, type SolidDerived, type Topology } from '@core/solid';
import { moduleFeatures } from '@core/solidShape';
import { densityOf } from '@core/templates';
import type { Geometry, ModuleDef } from '@core/types';
import { threeMfFiles } from '@core/mesh3mf';
import { stlOnBed } from '@core/printing';
import type { ExportFormat, KernelApi } from '../kernel/Kernel';
import { zipFiles } from '../board/zip';
import type { ProjectStore } from '../store';

/** Part of every mesh hash: change it when the kernel or the meshing settings change, and old caches are ignored. */
const KERNEL_TAG = 'occt8/replicad-1.2.1/mesh-1';
const MAX_STEP_BYTES = 80 * 1024 * 1024;
const MESHES_IN_MEMORY = 64;
const SNAPSHOTS_KEPT = 200;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'part';
const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

export interface DefineOptions {
  /** Also add one instance to the assembly. */
  place?: boolean;
  assemblyId?: string;
  /** Optional caller snapshot, checked again after the asynchronous kernel build. */
  source?: { projectId: string; revision: number };
  /** The editor supplies its entire manufacturing draft, including deleted fields. */
  replaceManufacturing?: boolean;
  scope?: string;
}

/** Mesh and topology are derived together; hash identifies their exact immutable contents. */
export interface GeometrySnapshot {
  moduleId: string;
  featureIdentity: string;
  hash: string;
  derived: SolidDerived;
  topology: Topology;
}

/**
 * Everything about parts with real solid geometry: turning feature lists into measured,
 * meshed modules through the kernel, keeping imported STEP files, serving meshes to the
 * UI and writing STEP / STL for manufacturing.
 */
export class SolidService {
  private readonly meshDir: string;
  readonly exportsDir: string;
  private derivedByHash = new Map<string, SolidDerived>();
  private meshByHash = new Map<string, Uint8Array>();
  private snapshots = new Map<string, Promise<Omit<GeometrySnapshot, 'moduleId' | 'featureIdentity'>>>();

  constructor(private store: ProjectStore, private kernel: KernelApi, dataDir: string) {
    this.meshDir = join(dataDir, 'cache', 'mesh');
    this.exportsDir = join(dataDir, 'exports');
    for (const dir of [this.meshDir, this.exportsDir]) mkdirSync(dir, { recursive: true });
  }

  /** Catalog primitives and custom solids share this read-only snapshot; no module is changed. */
  async geometry(moduleId: string, featureOwners = false): Promise<GeometrySnapshot> {
    const def = this.store.lookup(moduleId);
    if (!def) throw new Error(`Module "${moduleId}" is not in the catalog or the project.`);
    const features = moduleFeatures(def);
    return { moduleId, featureIdentity: JSON.stringify(features), ...await this.geometryFeatures(features, featureOwners) };
  }

  /** The exact mesh and topology of an unsaved or partially rebuilt feature sequence. */
  async geometryFeatures(raw: unknown, featureOwners = false): Promise<Omit<GeometrySnapshot, 'moduleId' | 'featureIdentity'>> {
    const features = normalizeFeatures(raw);
    const assets = this.assetsFor(features);
    const key = sha(KERNEL_TAG + (featureOwners ? '/feature-owners/' : '') + JSON.stringify(features) + Object.keys(assets).sort().map((name) => `${name}:${sha(assets[name])}`).join('|'));
    let known = this.snapshots.get(key);
    if (!known) {
      if (this.snapshots.size >= SNAPSHOTS_KEPT) this.snapshots.clear();
      known = this.kernel.snapshot(features, assets, featureOwners).then((built) => {
        // Counts alone cannot detect a different triangulation or a different assignment of faces.
        const hash = sha(key + sha(built.mesh) + JSON.stringify(built.topology)).slice(0, 24);
        const derived: SolidDerived = { ...built.derived, hash };
        this.remember(hash, built.mesh);
        writeFileSync(join(this.meshDir, `${hash}.rsm`), built.mesh);
        return { hash, derived, topology: built.topology };
      });
      this.snapshots.set(key, known);
      known.catch(() => { if (this.snapshots.get(key) === known) this.snapshots.delete(key); });
    }
    return structuredClone(await known);
  }

  /** Optional hash binding refuses stale picks after the module's geometry changes. */
  async topology(moduleId: string, expectedHash?: string, featureOwners = false): Promise<Topology> {
    const snapshot = await this.geometry(moduleId, featureOwners);
    if (expectedHash !== undefined && snapshot.hash !== expectedHash) throw new Error(`The geometry of "${moduleId}" changed; request its current geometry before picking.`);
    return snapshot.topology;
  }

  // ───────────── building ─────────────

  /** The imported STEP files a feature list refers to: they are kept with the project, in its package. */
  assetsFor(features: Feature[]): Record<string, Uint8Array> {
    const out: Record<string, Uint8Array> = {};
    for (const name of stepAssets(features)) {
      const bytes = this.store.asset(name);
      if (!bytes) throw new Error(`The imported STEP file "${name}" is not in the project's folder (assets/models), so this part cannot be rebuilt.`);
      out[name] = bytes;
    }
    return out;
  }

  private remember(hash: string, mesh: Uint8Array): void {
    this.meshByHash.set(hash, mesh);
    if (this.meshByHash.size > MESHES_IN_MEMORY) this.meshByHash.delete(this.meshByHash.keys().next().value!);
  }

  /** Validates and builds a feature list (or recalls an identical earlier build): measured properties, mesh kept for the UI. */
  async derive(rawFeatures: unknown): Promise<{ features: Feature[]; derived: SolidDerived }> {
    const features = normalizeFeatures(rawFeatures);
    const hash = sha(KERNEL_TAG + JSON.stringify(features)).slice(0, 24);
    const known = this.derivedByHash.get(hash);
    if (known && (this.meshByHash.has(hash) || existsSync(join(this.meshDir, `${hash}.rsm`)))) return { features, derived: known };
    const built = await this.kernel.build(features, this.assetsFor(features));
    const derived: SolidDerived = { hash, ...built.derived };
    this.derivedByHash.set(hash, derived);
    this.remember(hash, built.mesh);
    writeFileSync(join(this.meshDir, `${hash}.rsm`), built.mesh);
    return { features, derived };
  }

  /** The display mesh for a hash the UI asks for: from memory, from disk, or rebuilt from the module that owns it. */
  async mesh(hash: string): Promise<Uint8Array | null> {
    const hit = this.meshByHash.get(hash);
    if (hit) return hit;
    const file = join(this.meshDir, `${hash}.rsm`);
    if (existsSync(file)) {
      const data = readFileSync(file);
      this.remember(hash, data);
      return data;
    }
    const owner = [...this.store.project.customModules, ...this.store.library, ...this.store.carried].find((m) => m.solid?.derived?.hash === hash);
    if (!owner?.solid) return null;
    await this.derive(owner.solid.features);
    return this.meshByHash.get(hash) ?? null;
  }

  // ───────────── modules ─────────────

  /** A box the size of the part: what the pure core uses for placement and quick overlap checks. */
  private proxy(derived: SolidDerived, color: string | undefined): Geometry {
    const { min, max } = derived.bounds;
    return {
      primitives: [
        {
          shape: { type: 'box', size: [Math.max(0.01, max[0] - min[0]), Math.max(0.01, max[1] - min[1]), Math.max(0.01, max[2] - min[2])] },
          position: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
          ...(color ? { color } : {}),
        },
      ],
    };
  }

  /**
   * Defines (or replaces) a custom module whose shape is a feature list: builds it, fills
   * in what the kernel measured (bounds, volume, mass when the material is known) and
   * stores it in the project.
   */
  async defineModule(raw: unknown, origin: string, opts: DefineOptions = {}): Promise<Record<string, unknown>> {
    const source = opts.source ?? { projectId: this.store.project.id, revision: this.store.rev };
    if (typeof source.projectId !== 'string' || !Number.isInteger(source.revision) || source.revision < 0) throw new Error('A source project ID and non-negative revision are required.');
    const requireCurrent = () => {
      if (source.projectId !== this.store.project.id || source.revision !== this.store.rev) throw new Error('The design changed while this part was being prepared. Nothing was stored; pick or edit the current part and retry.');
    };
    requireCurrent();
    const { def, derived } = await this.prepare(raw);
    requireCurrent();
    const defined = this.store.dispatch({ type: 'module.define', module: def, replaceManufacturing: opts.replaceManufacturing }, origin, opts.scope);
    const out: Record<string, unknown> = { moduleId: def.id, replaced: defined.replaced, usedBy: defined.usedBy, volume_mm3: derived.volume_mm3, bounds: derived.bounds, centerOfMass: derived.centerOfMass, mass_g: def.mass_g };
    if (opts.place) out.part = this.store.dispatch({ type: 'part.add', moduleId: def.id, ...(opts.assemblyId ? { assemblyId: opts.assemblyId } : {}) }, origin);
    return out;
  }

  /** Builds a solid module without storing it: validated, measured, meshed, mass filled in. */
  async prepare(raw: unknown): Promise<{ def: ModuleDef; derived: SolidDerived }> {
    const input = (raw ?? {}) as Record<string, any>;
    if (!input.solid) throw new Error('This module has no solid features.');
    const { features, derived } = await this.derive(input.solid.features);
    const hasQuickShape = Array.isArray(input.geometry?.primitives) && input.geometry.primitives.length > 0;
    const def: ModuleDef = normalizeModule(
      { ...input, solid: { ...input.solid, features, derived }, geometry: hasQuickShape ? input.geometry : this.proxy(derived, input.solid.color) },
      'project',
    );
    const density = densityOf(def.parametric?.material ?? def.manufacturing?.material);
    if (derived.volume_mm3 > 0) {
      def.specs = { ...def.specs, volume_cm3: Math.round(derived.volume_mm3 / 10) / 100 };
      if (density) def.mass_g = Math.round(derived.volume_mm3 * density * (def.manufacturing?.fill ?? 1) * 10) / 10;
    }
    return { def, derived };
  }

  /**
   * Turns a STEP file (a vendor's model of a motor, a bearing, a bracket …) or an STL mesh (an
   * open-source printed part) into a module; an STL becomes a faceted solid.
   * The file is copied into the project's package under its content hash; the module's
   * only feature refers to that copy.
   */
  async importStep(path: string, module: Record<string, unknown>, origin: string, opts: DefineOptions = {}): Promise<Record<string, unknown>> {
    if (!/\.(step|stp|stl)$/i.test(path)) throw new Error('Only STEP files (.step, .stp) and STL meshes (.stl) can be imported.');
    if (!existsSync(path)) throw new Error(`File not found: ${path}`);
    const size = statSync(path).size;
    if (size > MAX_STEP_BYTES) throw new Error(`The file is ${(size / 1e6).toFixed(0)} MB; imports are limited to ${MAX_STEP_BYTES / 1024 / 1024} MB.`);
    const bytes = readFileSync(path);
    const asset = `${sha(bytes).slice(0, 32)}.${/\.stl$/i.test(path) ? 'stl' : 'step'}`;
    if (!this.store.asset(asset)) this.store.putAsset(asset, bytes);

    const file = basename(path);
    const name = typeof module.name === 'string' && module.name.trim() ? module.name.trim() : basename(file, extname(file));
    return this.defineModule(
      {
        category: 'custom',
        description: `Imported from ${file}.`,
        ...module,
        id: typeof module.id === 'string' && module.id ? module.id : `import.${slug(name)}`.slice(0, 80),
        name,
        specs: { ...((module.specs as object) ?? {}), source_file: file },
        solid: { features: [{ op: 'step', asset }], color: '#aeb4be' },
      },
      origin,
      opts,
    );
  }

  /** Writes a solid module as STEP (exact geometry, for CNC and other CAD) or STL (mesh, for 3D printing). */
  /** The solid as STEP or STL — or 3MF (brief 211): the STL's mesh in millimetres, turned onto the bed as a printed part says it is printed. */
  async export(moduleId: string, format: ExportFormat | '3mf', file?: string): Promise<{ path: string; bytes: number }> {
    const def = this.store.lookup(moduleId);
    if (!def) throw new Error(`Module "${moduleId}" does not exist.`);
    if (!def.solid) throw new Error(`${def.name} is drawn from simple shapes, not from solid features, so there is no exact geometry to export. Parts made with create_solid_part, the parametric templates or import_step can be exported.`);
    const solid = await this.kernel.exportAs(def.solid.features, this.assetsFor(def.solid.features), format === '3mf' ? 'stl' : format);
    const data = format === '3mf' ? zipFiles(threeMfFiles(def.manufacturing?.process === '3d-print' ? stlOnBed(solid, def.manufacturing.print?.down) : solid, def.name)) : solid;
    const target = file ?? join(this.exportsDir, `${slug(def.name)}.${format}`);
    writeFileSync(target, data);
    return { path: target, bytes: data.byteLength };
  }
}
