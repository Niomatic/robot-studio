import { createContext, useContext } from 'react';
import { Euler, Matrix4 } from 'three';
import type { Pose } from '@core/joints';
import { DEG2RAD } from '@core/math';

/**
 * What draws a part is told where the part stands: the matrix that takes the part's own frame into the robot's.
 * The matrix is the layer's own and is used again for the next part: whoever is told copies what it needs.
 */
export type Put = (stands: Matrix4) => void;

interface Placed {
  put: Put;
  /** Where the project has the part; null until it has said. */
  base: Pose | null;
}

const same = (a: Pose, b: Pose): boolean => a.position.every((n, k) => n === b.position[k]) && a.rotation.every((n, k) => n === b.rotation[k]);

const stands = new Matrix4();
const turned = new Euler();

/**
 * Where the parts of one 3D view stand right now. A part is drawn once; after that it is
 * only moved — its transform is written straight to what draws it (its own object, or its
 * place among the copies of a batch), and the graphics card does the rest. So a joint that
 * is dragged, a motion that plays, the gizmo that carries a group and the physics drive move
 * the robot without React drawing anything again (brief 175): nothing is rebuilt, nothing
 * is laid out, a frame is asked for and that is all.
 *
 * Two things can move a part away from where the project has it, and both are only shown,
 * never stored here: `poses` — where a preview has the parts — and `move`, a rigid move of
 * some of them by the gizmo, on top of that.
 */
export class PoseLayer {
  private placed = new Map<string, Placed>();
  private poses: ReadonlyMap<string, Pose> | null = null;
  private move: { ids: ReadonlySet<string>; by: Matrix4; ended?: () => void } | null = null;
  /** Asks the view for a frame; the view sets it. */
  onChange: () => void = () => {};

  /**
   * A part is drawn by something that is to be told where it stands. Whatever drew it before is no longer told;
   * what the project said of the part stays known, so a part that only changes how it is drawn is not taken for a new one.
   */
  mount(id: string, put: Put): void {
    this.placed.set(id, { put, base: this.placed.get(id)?.base ?? null });
  }

  /** That no longer draws the part. Nothing happens if something else has taken the part over meanwhile. */
  unmount(id: string, put: Put): void {
    if (this.placed.get(id)?.put === put) this.placed.delete(id);
  }

  /**
   * Where the project has a part. A part the gizmo is carrying that gets another place from the project has
   * been stored there (or was moved by somebody else): the gizmo's move is over, in the same breath — so the
   * part is never shown moved twice, nor back where it was.
   */
  stand(id: string, base: Pose): void {
    const entry = this.placed.get(id);
    if (!entry) return;
    const elsewhere = entry.base !== null && !same(entry.base, base);
    entry.base = base;
    if (elsewhere && this.move?.ids.has(id)) {
      const { ended } = this.move;
      this.showMove(null, null);
      ended?.();
    }
    this.place(id);
    this.onChange();
  }

  /**
   * Shows the parts where a preview has them (by part id); null shows them where the project has them. Only the
   * parts whose pose is another object than the one shown are told: a preview that keeps the objects of the parts
   * it did not move (as the poses worked out from the ones before do) costs what it moved.
   */
  showPoses(poses: ReadonlyMap<string, Pose> | null): void {
    if (poses === this.poses) return;
    const before = this.poses;
    this.poses = poses;
    if (before) for (const [id, pose] of before) if (poses?.get(id) !== pose) this.place(id);
    if (poses) for (const id of poses.keys()) if (!before?.has(id)) this.place(id);
    this.onChange();
  }

  /** Shows these parts moved as one by `by` (a matrix in the robot's frame); null ends it. `ended` is told when the project ends it (see stand). */
  showMove(ids: ReadonlySet<string> | null, by: Matrix4 | null, ended?: () => void): void {
    const before = this.move;
    this.move = ids && by ? { ids, by: by.clone(), ended } : null;
    for (const id of new Set([...(before?.ids ?? []), ...(ids ?? [])])) this.place(id);
    this.onChange();
  }

  /**
   * Where a part stands right now — the matrix from its own frame into the robot's, the one what draws it is told — written
   * into `out`; false for a part the layer has no place for. What follows a part on the screen (a callout) reads it from here.
   */
  standsOf(id: string, out: Matrix4): boolean {
    const entry = this.placed.get(id);
    const pose = entry && (this.poses?.get(id) ?? entry.base);
    if (!pose) return false;
    const { position, rotation } = pose;
    out.makeRotationFromEuler(turned.set(rotation[0] * DEG2RAD, rotation[1] * DEG2RAD, rotation[2] * DEG2RAD)).setPosition(position[0], position[1], position[2]);
    if (this.move?.ids.has(id)) out.premultiply(this.move.by);
    return true;
  }

  /** True while the gizmo is carrying parts that the project has somewhere else. */
  get moving(): boolean {
    return this.move !== null;
  }

  private place(id: string): void {
    const entry = this.placed.get(id);
    if (entry && this.standsOf(id, stands)) entry.put(stands);
  }
}

const Context = createContext<PoseLayer | null>(null);

export const PoseLayerProvider = Context.Provider;

/** The pose layer of the 3D view this part is drawn in. */
export function usePoseLayer(): PoseLayer {
  const layer = useContext(Context);
  if (!layer) throw new Error('A part is drawn outside a 3D view of the robot.');
  return layer;
}
