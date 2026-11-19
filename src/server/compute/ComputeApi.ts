import { distanceField, type DistanceField } from '@core/distanceField';
import { kicadProjectFromTexts, type KicadImportTexts } from '@core/kicadSchematic';
import type { Project } from '@core/types';
import type { WireClash } from '@core/wireClash';
import { clashWires, layWires, type WireClashJob, type WireLayJob } from '@core/wireLay';
import type { Lie } from '@core/wirePhysics';

/**
 * Pure computations too heavy for the server's own thread (brief 154): each takes plain data and returns plain data,
 * so it runs the same in a worker thread as here. A new one is a method here; nothing else changes.
 */
export interface ComputeApi {
  /** A solid as a grid of distances to its surface: what a wire is pushed out of (core/distanceField.ts). */
  distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell?: number): Promise<DistanceField>;
  /** A KiCad schematic read and built as a project (core/kicadSchematic.ts): a design of a thousand parts takes seconds. */
  kicadProject(input: KicadImportTexts): Promise<{ project: Project; warnings: string[] }>;
  /** Wires taken through poses and laid by physics (core/wireLay.ts): a second and more for a robot's wires in a new pose (brief 175). */
  layWires(job: WireLayJob): Promise<Lie[]>;
  /** Wires as they lie against the meshes of the solids (core/wireLay.ts). */
  clashWires(job: WireClashJob): Promise<WireClash[]>;
}

export const localCompute: ComputeApi = {
  async distanceField(mesh, cell) { return distanceField(mesh, cell); },
  async kicadProject(input) { return kicadProjectFromTexts(input); },
  async layWires(job) { return layWires(job); },
  async clashWires(job) { return clashWires(job); },
};
