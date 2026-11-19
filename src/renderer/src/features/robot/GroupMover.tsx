import { TransformControls } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DEG2RAD } from '@core/math';
import { dispatch, useApp } from '@/state/store';
import type { Mover } from '@/features/robot/mover';
import { usePoseLayer } from '@/features/robot/pose/PoseLayer';
import { useSetting } from '@/state/settings';

/**
 * Parts that move as one — everything fixed together, or a whole sub-assembly. The gizmo
 * moves an empty pivot; the parts follow through the pose layer, which only writes their
 * transforms (brief 175): they stay where they are drawn, none is drawn again while the
 * hand moves. The move is stored on release. One pivot and one gizmo serve every group in
 * turn: picking another part moves them there, it does not build them again.
 */
export function GroupMover({ mover }: { mover: Extract<Mover, { kind: 'group' }> }) {
  const mode = useApp((s) => s.transformMode);
  const snap = useApp((s) => s.snap);
  const snapMove = useSetting('robot.snapMove');
  const snapTurn = useSetting('robot.snapTurn');
  const layer = usePoseLayer();
  const pivot = useMemo(() => new THREE.Group(), []);
  // The group as it is now, for what is called later than it was made.
  const now = useRef(mover);
  now.current = mover;

  const rest = () => {
    pivot.position.set(...now.current.pivot);
    pivot.quaternion.identity();
    pivot.updateMatrix();
  };
  // Another group, or this one in another place (its move was stored): the pivot starts at the group's own point, unturned.
  useLayoutEffect(() => {
    rest();
    layer.onChange();
    return () => layer.showMove(null, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer, pivot, mover.key]);

  const follow = () => {
    const [x, y, z] = now.current.pivot;
    pivot.updateMatrix();
    // How far the pivot has come from rest is the move. The layer ends it by itself the moment the project has the parts in their new places.
    layer.showMove(now.current.ids, new THREE.Matrix4().multiplyMatrices(pivot.matrix, new THREE.Matrix4().makeTranslation(-x, -y, -z)), rest);
  };
  const back = () => {
    rest();
    layer.showMove(null, null);
  };
  const commit = () => {
    pivot.updateMatrix();
    const command = now.current.commit(pivot.matrix.clone());
    if (!command) return back();
    // Refused (a part is held, the project changed): the parts go back to where they are.
    void dispatch(command).then((stored) => {
      if (!stored) back();
    });
  };
  return (
    <>
      <primitive object={pivot} />
      <TransformControls object={pivot} mode={mode} size={0.85} space={mode === 'rotate' ? 'local' : 'world'} translationSnap={snap ? snapMove : null} rotationSnap={snap ? snapTurn * DEG2RAD : null} onObjectChange={follow} onMouseUp={commit} />
    </>
  );
}
