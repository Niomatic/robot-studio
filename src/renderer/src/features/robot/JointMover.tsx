import { useLayoutEffect, useRef, type RefObject } from 'react';
import { JointHandle, type Ring } from '@/features/robot/JointHandle';
import type { Mover } from '@/features/robot/mover';
import { useBodyDrag, type BodyDrag } from '@/features/robot/useBodyDrag';

/**
 * A joint, movable the one way it allows: drag any part it carries by its body, or use its
 * ring / arrow. Nothing here can pull a part off its joint. The parts stay where they are
 * drawn — the view hands their pointer events to `drag` while this is mounted (brief 175).
 */
export function JointMover({ mover, carried, drag }: { mover: Extract<Mover, { kind: 'joint' }>; carried: ReadonlySet<string>; drag: RefObject<BodyDrag | null> }) {
  const ring = useRef<Ring>(null);
  const body = useBodyDrag(mover.mate, mover.anchor, mover.axis, carried, () => !!ring.current?.axis);
  useLayoutEffect(() => {
    drag.current = body;
    return () => {
      drag.current = null;
    };
  });
  return <JointHandle mate={mover.mate} anchor={mover.anchor} axis={mover.axis} ring={ring} />;
}
