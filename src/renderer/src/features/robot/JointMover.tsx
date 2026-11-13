import { useRef, type ReactNode } from 'react';
import { JointHandle, type Ring } from '@/features/robot/JointHandle';
import type { Mover } from '@/features/robot/mover';
import { useBodyDrag } from '@/features/robot/useBodyDrag';

/**
 * The parts a joint carries, movable the one way the joint allows: drag any of them by
 * its body, or use the joint's ring / arrow. Nothing here can pull a part off its joint.
 */
export function JointMover({ mover, children }: { mover: Extract<Mover, { kind: 'joint' }>; children: ReactNode }) {
  const ring = useRef<Ring>(null);
  const drag = useBodyDrag(mover.mate, mover.anchor, mover.axis, () => !!ring.current?.axis);
  return (
    <>
      <group {...drag}>{children}</group>
      <JointHandle mate={mover.mate} anchor={mover.anchor} axis={mover.axis} ring={ring} />
    </>
  );
}
