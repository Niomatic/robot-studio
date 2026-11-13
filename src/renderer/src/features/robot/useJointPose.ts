import { useEffect, useRef } from 'react';
import { joints, type JointMate } from '@core/joints';
import { dispatch, useApp } from '@/state/store';

/**
 * Joints being moved by hand in the 3D view. The robot follows as a preview; the pose is
 * stored once, when the hand lets go.
 */
export function usePosePreview() {
  const setPreview = useApp((s) => s.setJointPreview);
  // Where the hand has taken the joints (by mate id); null when nothing has moved since the last store.
  const shown = useRef<Record<string, number> | null>(null);
  useEffect(() => () => setPreview(null), [setPreview]);

  return {
    show(values: Record<string, number>): void {
      shown.current = values;
      setPreview(values);
    },
    store(): void {
      const now = new Map(joints(useApp.getState().project!).map((m) => [m.id, m.joint.value]));
      const changed = Object.fromEntries(Object.entries(shown.current ?? {}).filter(([id, value]) => now.get(id) !== value));
      shown.current = null;
      if (!Object.keys(changed).length) return setPreview(null);
      // The preview stays until the stored pose is back, so the robot does not flick to the old one in between.
      void dispatch({ type: 'joint.move', values: changed }).finally(() => setPreview(null));
    },
  };
}

/** One joint moved by its ring or by a part's body: `show` takes how far it has travelled from where it stands. */
export function useJointPose(mate: JointMate) {
  const pose = usePosePreview();
  return {
    /** Show the joint this far from where it stands (degrees or mm), kept inside its limits. */
    show(travelled: number, step = 1): void {
      const { joint } = mate;
      pose.show({ [mate.id]: Math.min(joint.max, Math.max(joint.min, Math.round((joint.value + travelled) / step) * step)) });
    },
    store: pose.store,
  };
}
