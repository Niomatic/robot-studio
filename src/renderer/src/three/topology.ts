import { useSyncExternalStore } from 'react';
import type { Topology } from '@core/solid';
import { client } from '@/state/api';

/**
 * The faces and edges of a module's solid, asked from the kernel once per module shape
 * and kept. Null while the answer is on its way, or when it could not be worked out.
 */

const known = new Map<string, Topology | null>();
const listeners = new Set<() => void>();
let version = 0;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** `key` identifies the shape (the mesh hash): the same module with a new shape is asked again. */
export function useTopology(moduleId: string, key: string | undefined): Topology | null {
  useSyncExternalStore(subscribe, () => version);
  if (!key) return null;
  const id = `${moduleId}|${key}`;
  if (!known.has(id)) {
    known.set(id, null);
    void client
      .call<Topology>('solid.topology', { moduleId })
      .then((found) => known.set(id, found))
      // A failure leaves null: the part simply cannot be picked on.
      .catch(() => undefined)
      .finally(() => {
        version++;
        listeners.forEach((fn) => fn());
      });
  }
  return known.get(id) ?? null;
}

/** The face a triangle of the display mesh belongs to. */
export function faceOfTriangle(topology: Topology, triangle: number): number {
  const index = triangle * 3;
  return topology.faceRanges.findIndex(([start, count]) => index >= start && index < start + count);
}
