import { distanceField, type DistanceField } from '@core/distanceField';
import { parseGcode, summarizeToolpath, type ToolpathMachine, type ToolpathSummary } from '@core/gcode';
import { kicadProjectFromTexts, type KicadImportTexts } from '@core/kicadSchematic';
import type { Project } from '@core/types';
import type { WireClash } from '@core/wireClash';
import { clashWires, layWires, type WireClashJob, type WireLayJob } from '@core/wireLay';
import type { Lie } from '@core/wirePhysics';

/** A job that somebody is waiting for by name goes ahead of the ones that are waiting their turn. */
export interface ComputeOptions {
  urgent?: boolean;
}

/**
 * Pure computations too heavy for the server's own thread (brief 154): each takes plain data and returns plain data,
 * so it runs the same in a worker thread as here. A new one is a method here; nothing else changes.
 */
export interface ComputeApi {
  /** How many wire jobs it works on at once: its threads. Absent means one. */
  readonly lanes?: number;
  /** A solid as a grid of distances to its surface: what a wire is pushed out of (core/distanceField.ts). */
  distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell?: number): Promise<DistanceField>;
  /** A KiCad schematic read and built as a project (core/kicadSchematic.ts): a design of a thousand parts takes seconds. */
  kicadProject(input: KicadImportTexts): Promise<{ project: Project; warnings: string[] }>;
  /**
   * Wires taken through poses and laid by physics (core/wireLay.ts). A long wire takes half a second, so a robot's wires
   * are handed over a portion at a time (server/wires/LayQueue.ts): no job comes near the time limit of its thread.
   */
  layWires(job: WireLayJob, options?: ComputeOptions): Promise<Lie[]>;
  /** Wires as they lie against the meshes of the solids (core/wireLay.ts). */
  clashWires(job: WireClashJob, options?: ComputeOptions): Promise<WireClash[]>;
  /** A G-code program interpreted and told in numbers (core/gcode, brief 211): a file of a million lines takes a second. */
  toolpathSummary(bytes: Uint8Array, machine?: ToolpathMachine): Promise<ToolpathSummary>;
}

export const localCompute: ComputeApi = {
  async distanceField(mesh, cell) { return distanceField(mesh, cell); },
  async kicadProject(input) { return kicadProjectFromTexts(input); },
  async layWires(job) { return layWires(job); },
  async clashWires(job) { return clashWires(job); },
  async toolpathSummary(bytes, machine) { return summarizeToolpath(parseGcode(bytes), machine); },
};
