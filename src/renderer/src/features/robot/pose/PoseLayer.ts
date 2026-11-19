import { createContext, useContext } from 'react';
import { Matrix4, Vector3, type Object3D } from 'three';
import type { Pose } from '@core/joints';
import { DEG2RAD } from '@core/math';

interface Placed {
  object: Object3D;
  /** Where the project has the part; null until it has said. */
  base: Pose | null;
}

const same = (a: Pose, b: Pose): boolean => a.position.every((n, k) => n === b.position[k]) && a.rotation.every((n, k) => n === b.rotation[k]);

const moved = new Matrix4();
const scale = new Vector3();

/**
 * Where the parts of one 3D view stand right now. A part is drawn once; after that it is
 * only moved — its transform is written straight onto its object, and the graphics card
 * does the rest. So a joint that is dragged, a motion that plays, the gizmo that carries a
 * group and the physics drive move the robot without React drawing anything again
 * (brief 175): nothing is rebuilt, nothing is laid out, a frame is asked for and that is all.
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

  /** A part's object joins the layer; the returned function takes it out again. */
  mount(id: string, object: Object3D): () => void {
    this.placed.set(id, { object, base: null });
    return () => {
      if (this.placed.get(id)?.object === object) this.placed.delete(id);
    };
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

  /** Shows the parts where a preview has them (by part id); null shows them where the project has them. */
  showPoses(poses: ReadonlyMap<string, Pose> | null): void {
    if (poses === this.poses) return;
    const before = this.poses;
    this.poses = poses;
    for (const id of this.placed.keys()) if (before?.has(id) || poses?.has(id)) this.place(id);
    this.onChange();
  }

  /** Shows these parts moved as one by `by` (a matrix in the robot's frame); null ends it. `ended` is told when the project ends it (see stand). */
  showMove(ids: ReadonlySet<string> | null, by: Matrix4 | null, ended?: () => void): void {
    const before = this.move;
    this.move = ids && by ? { ids, by: by.clone(), ended } : null;
    for (const id of new Set([...(before?.ids ?? []), ...(ids ?? [])])) this.place(id);
    this.onChange();
  }

  /** True while the gizmo is carrying parts that the project has somewhere else. */
  get moving(): boolean {
    return this.move !== null;
  }

  private place(id: string): void {
    const entry = this.placed.get(id);
    if (!entry) return;
    const { object } = entry;
    const pose = this.poses?.get(id) ?? entry.base;
    if (!pose) return;
    const { position, rotation } = pose;
    object.position.set(position[0], position[1], position[2]);
    object.rotation.set(rotation[0] * DEG2RAD, rotation[1] * DEG2RAD, rotation[2] * DEG2RAD);
    if (!this.move?.ids.has(id)) return;
    object.updateMatrix();
    moved.multiplyMatrices(this.move.by, object.matrix).decompose(object.position, object.quaternion, scale);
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
