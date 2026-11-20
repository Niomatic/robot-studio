import { decodeMesh } from '@core/meshCodec';
import { convexHull, type KernelMesh, type ModelShapes } from '@core/robotModel';
import { moduleFeatures } from '@core/solidShape';
import type { ModuleDef, ModuleLookup, Project } from '@core/types';
import type { SolidService } from '../solids/SolidService';

/**
 * The shapes the robot description needs from the CAD kernel (package L2): the convex hull of each part made here, which it
 * collides as, and — for an export — every part's surface, which it looks like. The meshes are the kernel's (built in its
 * worker, kept on disk by the solid service); a hull is worked out once per mesh and kept for as long as the app runs.
 */
export class PhysicsShapes {
  private hulls = new Map<string, Promise<KernelMesh | null>>();
  private surfaces = new Map<string, Promise<KernelMesh | null>>();

  constructor(private solids: Pick<SolidService, 'mesh' | 'derive'>) {}

  /** The kernel's mesh of a module: its solid's when it is made here, its simple shapes' as a solid otherwise. */
  private async meshOf(def: ModuleDef, own: boolean): Promise<{ hash: string; mesh: KernelMesh } | null> {
    let hash = own ? def.solid?.derived?.hash : undefined;
    if (!hash) hash = (await this.solids.derive(own && def.solid ? def.solid.features : moduleFeatures(def))).derived.hash;
    const bytes = await this.solids.mesh(hash);
    if (!bytes) return null;
    const { positions, indices } = decodeMesh(bytes);
    return { hash, mesh: { positions, indices } };
  }

  private hull(def: ModuleDef): Promise<KernelMesh | null> {
    const key = def.solid?.derived?.hash ?? JSON.stringify(def.solid?.features ?? null);
    let known = this.hulls.get(key);
    if (!known) {
      known = this.meshOf(def, true).then((found) => (found ? convexHull(found.mesh.positions, 0.2) : null));
      this.hulls.set(key, known);
      // A kernel that failed this time is asked again next time.
      known.catch(() => this.hulls.delete(key));
    }
    return known.catch((e) => {
      console.error(`[robot-studio] physics: the shape of ${def.name} could not be built — ${(e as Error).message} It collides as its box.`);
      return null;
    });
  }

  private surface(def: ModuleDef): Promise<KernelMesh | null> {
    const key = def.solid?.derived?.hash ?? `${def.id}:${JSON.stringify(def.geometry)}`;
    let known = this.surfaces.get(key);
    if (!known) {
      known = this.meshOf(def, !!def.solid).then((found) => found?.mesh ?? null);
      this.surfaces.set(key, known);
      known.catch(() => this.surfaces.delete(key));
    }
    return known.catch(() => null);
  }

  /** The hulls of the project's made parts and, with `visuals`, the surface of every part: what buildRobotModel takes. */
  async of(project: Project, lookup: ModuleLookup, opts: { visuals?: boolean } = {}): Promise<ModelShapes> {
    const modules = new Map<string, ModuleDef>();
    for (const part of project.parts) {
      if (part.route || part.visible === false) continue;
      const def = lookup(part.moduleId);
      if (def) modules.set(def.id, def);
    }
    const hulls = new Map<string, KernelMesh>();
    const visuals = new Map<string, KernelMesh>();
    await Promise.all(
      [...modules.values()].map(async (def) => {
        if (def.solid && def.category !== 'fastener') {
          const hull = await this.hull(def);
          if (hull) hulls.set(def.id, hull);
        }
        if (opts.visuals) {
          const surface = await this.surface(def);
          if (surface) visuals.set(def.id, surface);
        }
      }),
    );
    return opts.visuals ? { hulls, visuals } : { hulls };
  }
}
