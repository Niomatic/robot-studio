import type { ModuleDef, PartInstance } from '@core/types';
import type { PartLook } from '@/three/display';

/** A part as a view draws it: what it is, and how it looks there. */
export interface Shown {
  part: PartInstance;
  def: ModuleDef;
  look: PartLook;
}

/** Parts drawn alike — one shape, one look — and so drawn together, as copies of one thing. */
export interface Batch {
  /** Says which batch it is, from one drawing of the view to the next. */
  key: string;
  def: ModuleDef;
  look: PartLook;
  /** Its parts are hidden: in the scene, where the pointer finds them, and not drawn. */
  hidden: boolean;
  /** In the order the view has them: a part's place in this list is its number in the batch. */
  parts: PartInstance[];
}

/**
 * Sorts the parts a view shows into those drawn one by one (`alone` says which) and batches
 * of parts that are the same module with the same look. A robot is mostly copies — screws,
 * servos, brackets — so the batches are few, however many parts there are; and a batch is
 * drawn in one go (brief 175). The order is the view's own, so a batch nothing changed in
 * comes out with the same parts in the same places.
 */
export function batched(shown: readonly Shown[], alone: (item: Shown) => boolean): { alone: Shown[]; batches: Batch[] } {
  const single: Shown[] = [];
  const batches: Batch[] = [];
  // By the module's id, not its object: the keys of the batches are then one each, whatever the lookup hands out.
  const byShape = new Map<string, Map<string, Batch>>();
  for (const item of shown) {
    if (alone(item)) {
      single.push(item);
      continue;
    }
    const hidden = item.part.visible === false;
    // A hidden part has no look: all hidden copies of a shape are one batch.
    const how = hidden ? 'hidden' : item.look;
    let looks = byShape.get(item.def.id);
    if (!looks) byShape.set(item.def.id, (looks = new Map()));
    let batch = looks.get(how);
    if (!batch) {
      batch = { key: `${item.def.id}|${how}`, def: item.def, look: item.look, hidden, parts: [] };
      looks.set(how, batch);
      batches.push(batch);
    }
    batch.parts.push(item.part);
  }
  return { alone: single, batches };
}

/** What a batch does about its parts having changed. */
export interface Resettling {
  /** This number is now this part's. */
  take(slot: number, part: PartInstance): void;
  /** This part stands somewhere (a new part of the batch, another number, or another place in the project). */
  stand(slot: number, part: PartInstance): void;
  /** This part no longer has this number. Told after every `take`, so a part that only changed numbers is not lost. */
  leave(slot: number, part: PartInstance): void;
}

/**
 * A batch's parts were `before` and are `after`: says what that means for the numbers they
 * are drawn under, touching only what changed. Parts are compared as objects — the project
 * keeps the object of a part nothing changed in.
 */
export function resettle(before: readonly PartInstance[], after: readonly PartInstance[], on: Resettling): void {
  for (let i = 0; i < after.length; i++) {
    const part = after[i];
    const was = before[i];
    const other = was?.id !== part.id;
    if (other) on.take(i, part);
    if (other || was.position !== part.position || was.rotation !== part.rotation) on.stand(i, part);
  }
  for (let i = 0; i < before.length; i++) if (after[i]?.id !== before[i].id) on.leave(i, before[i]);
}

/** Room for this many copies: the next power of two, so a batch that gains a part is rarely built again. */
export const roomFor = (count: number): number => 2 ** Math.ceil(Math.log2(Math.max(1, count)));
