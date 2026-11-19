import type { Object3D } from 'three';
import type { PartInstance } from '@core/types';

/**
 * The part a thing of the scene belongs to. A part drawn by itself says so on its object
 * (`userData.part`); a copy in a batch is one of many drawn by the same object, and is told
 * by its number among them (`userData.parts`, in the batch's order).
 */
export function partOfHit(hit: { object: Object3D; instanceId?: number }): string | undefined {
  for (let o: Object3D | null = hit.object; o; o = o.parent) {
    if (o.userData.part) return o.userData.part as string;
    const parts = o.userData.parts as readonly PartInstance[] | undefined;
    if (parts) return hit.instanceId === undefined ? undefined : parts[hit.instanceId]?.id;
  }
  return undefined;
}
