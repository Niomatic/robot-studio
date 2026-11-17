import { distanceField, type DistanceField } from '@core/distanceField';

/**
 * Pure computations too heavy for the server's own thread (brief 154): each takes plain data and returns plain data,
 * so it runs the same in a worker thread as here. A new one is a method here; nothing else changes.
 */
export interface ComputeApi {
  /** A solid as a grid of distances to its surface: what a wire is pushed out of (core/distanceField.ts). */
  distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell?: number): Promise<DistanceField>;
}

export const localCompute: ComputeApi = {
  async distanceField(mesh, cell) { return distanceField(mesh, cell); },
};
