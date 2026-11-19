import { useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import type { ModuleDef, PartInstance } from '@core/types';
import { buildModule, moduleEdges } from '@/three/build';
import type { Drawn, PartLook } from '@/three/display';
import { InstanceSet } from '@/three/instances';
import { useSolid } from '@/three/solidMesh';
import { menuPart, openPart, pickPart } from '@/features/robot/partEvents';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import { resettle, roomFor } from './batches';
import { partOfHit } from './hit';

interface PartBatchProps {
  def: ModuleDef;
  look: PartLook;
  /** The materials of that look in the display style the view is in. */
  style: Drawn;
  /** Its parts are hidden: found under the pointer (Shift+Tab shows them again), not drawn and not clicked. */
  hidden: boolean;
  /** The parts, each a copy of the module: a part's place in the list is its number among the copies. */
  parts: readonly PartInstance[];
}

const NONE: readonly PartInstance[] = [];

// One copy of the many was clicked: the hit says which.
const click = (e: ThreeEvent<MouseEvent>) => {
  const id = partOfHit(e);
  if (id) pickPart(e, id);
};
const doubleClick = (e: ThreeEvent<MouseEvent>) => {
  const id = partOfHit(e);
  if (id) openPart(e, id);
};
const rightClick = (e: ThreeEvent<MouseEvent>) => {
  const id = partOfHit(e);
  if (id) menuPart(e, id);
};

/** The same batch as before: nothing about it is drawn or worked out again. */
const same = (a: PartBatchProps, b: PartBatchProps): boolean =>
  a.def === b.def && a.look === b.look && a.style === b.style && a.hidden === b.hidden && a.parts.length === b.parts.length && a.parts.every((part, i) => part === b.parts[i]);

/**
 * The parts of a view that are one module with one look, drawn together: every kind of
 * material of the shape is one draw for all of them, and so are their edges — where each
 * part drawn by itself costs those draws again. Which copy is which part is the order of
 * `parts`; where each stands is the pose layer's business, which writes the copy's matrix
 * and draws nothing again. When parts come, go or move in the project, only their own
 * numbers are written. See-through batches have no click handler, so they never block what
 * is behind them.
 */
export const PartBatch = memo(function PartBatch({ def, look, style, hidden, parts }: PartBatchProps) {
  const layer = usePoseLayer();
  const invalidate = useThree((s) => s.invalidate);
  // The kernel's solid when the module has one and it has arrived, the quick shape until then.
  const solid = useSolid(def);
  // Room only grows while the batch lives: picking one of its parts and letting it go builds nothing again.
  const room = useRef(0);
  room.current = Math.max(room.current, roomFor(parts.length));
  const size = room.current;
  const set = useMemo(() => new InstanceSet(solid ? [solid.faces] : buildModule(def), solid ? solid.edges : moduleEdges(def), size), [def, solid, size]);
  // The parts as the set has them: which number is whose.
  const held = useRef(NONE);

  useLayoutEffect(() => {
    // A new set knows no part yet: each is given its number below.
    held.current = NONE;
    return () => {
      held.current.forEach((part, i) => layer.unmount(part.id, set.slot(i)));
      set.dispose();
    };
  }, [set, layer]);

  useLayoutEffect(() => {
    set.dress(style);
    invalidate();
  }, [set, style, invalidate]);

  useLayoutEffect(() => {
    resettle(held.current, parts, {
      take: (i, part) => layer.mount(part.id, set.slot(i)),
      stand: (_, part) => layer.stand(part.id, part),
      leave: (i, part) => layer.unmount(part.id, set.slot(i)),
    });
    held.current = parts;
    set.count = parts.length;
    set.object.userData.parts = parts;
    invalidate();
  }, [set, parts, layer, invalidate]);

  const context = hidden || look === 'ghost' || look === 'faded';
  return <primitive object={set.object} visible={!hidden} onClick={context ? undefined : click} onDoubleClick={context ? undefined : doubleClick} onContextMenu={context ? undefined : rightClick} />;
}, same);
