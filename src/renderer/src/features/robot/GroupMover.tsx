import { TransformControls } from '@react-three/drei';
import { useState, type ReactNode } from 'react';
import type * as THREE from 'three';
import { DEG2RAD } from '@core/math';
import { dispatch, useApp } from '@/state/store';
import type { Mover } from '@/features/robot/mover';

/**
 * Parts that move as one — everything fixed together, or a whole sub-assembly — drawn
 * inside one group so the gizmo carries them all live. The move is stored on release.
 */
export function GroupMover({ mover, children }: { mover: Extract<Mover, { kind: 'group' }>; children: ReactNode }) {
  const mode = useApp((s) => s.transformMode);
  const snap = useApp((s) => s.snap);
  const [target, setTarget] = useState<THREE.Group | null>(null);
  const commit = () => {
    if (!target) return;
    target.updateMatrix();
    const command = mover.commit(target.matrix.clone());
    if (command) void dispatch(command);
  };
  return (
    <>
      {/* The key resets the group once the move has been stored and the parts have their new places. */}
      <group key={mover.key} ref={setTarget} position={mover.pivot}>
        {children}
      </group>
      {target && (
        <TransformControls object={target} mode={mode} size={0.85} space={mode === 'rotate' ? 'local' : 'world'} translationSnap={snap ? 1 : null} rotationSnap={snap ? 15 * DEG2RAD : null} onMouseUp={commit} />
      )}
    </>
  );
}
