import { useEffect, useRef } from 'react';
import type { JointMate } from '@core/joints';
import { dispatch, useApp } from '@/state/store';

/**
 * One joint being moved by hand in the 3D view — by its ring or by a part's body. The
 * robot follows as a preview; the pose is stored once, when the hand lets go.
 */
export function useJointPose(mate: JointMate) {
  const setPreview = useApp((s) => s.setJointPreview);
  // Where the hand has taken the joint; null when it has not been moved since the last store.
  const shown = useRef<number | null>(null);
  useEffect(() => () => setPreview(null), [setPreview]);

  return {
    /** Show the joint this far from where it stands (degrees or mm), kept inside its limits. */
    show(travelled: number, step = 1): void {
      const { joint } = mate;
      shown.current = Math.min(joint.max, Math.max(joint.min, Math.round((joint.value + travelled) / step) * step));
      setPreview({ [mate.id]: shown.current });
    },
    store(): void {
      const value = shown.current;
      shown.current = null;
      if (value === null || value === mate.joint.value) return setPreview(null);
      // The preview stays until the stored pose is back, so the robot does not flick to the old one in between.
      void dispatch({ type: 'joint.move', values: { [mate.id]: value } }).finally(() => setPreview(null));
    },
  };
}
