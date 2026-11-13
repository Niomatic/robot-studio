import { TransformControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { JointMate } from '@core/joints';
import { DEG2RAD } from '@core/math';
import type { Vec3 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { handleTravel } from '@/features/robot/handleTravel';

const Z = new THREE.Vector3(0, 0, 1);

interface JointHandleProps {
  mate: JointMate;
  /** A point on the joint's axis and its direction, in the world. */
  anchor: Vec3;
  axis: Vec3;
}

/**
 * The handle of a joint: a ring to turn it, or an arrow to slide it. It only moves the
 * one way the joint allows; the robot follows as a preview and the pose is stored on release.
 */
export function JointHandle({ mate, anchor, axis }: JointHandleProps) {
  const { joint } = mate;
  const setPreview = useApp((s) => s.setJointPreview);
  const snap = useApp((s) => s.snap);
  const [pivot, setPivot] = useState<THREE.Group | null>(null);
  const direction = useMemo(() => new THREE.Vector3(...axis).normalize(), [axis]);
  // The pivot's own Z lies along the joint axis, so the gizmo's Z ring / arrow is the joint's one freedom.
  const rest = useMemo(() => new THREE.Quaternion().setFromUnitVectors(Z, direction), [direction]);
  const value = useRef(joint.value);

  useEffect(() => () => setPreview(null), [setPreview]);

  const read = () => {
    if (!pivot) return;
    const travelled = handleTravel(joint.type, rest, pivot, new THREE.Vector3(...anchor), direction);
    value.current = Math.min(joint.max, Math.max(joint.min, Math.round(joint.value + travelled)));
    setPreview({ [mate.id]: value.current });
  };

  const commit = () => {
    setPreview(null);
    if (value.current !== joint.value) void dispatch({ type: 'joint.move', values: { [mate.id]: value.current } });
  };

  return (
    <>
      {/* The key puts the handle back at rest once the new pose has been stored. */}
      <group key={`${mate.id}:${joint.value}`} ref={setPivot} position={anchor} quaternion={rest} />
      {pivot && (
        <TransformControls
          object={pivot}
          mode={joint.type === 'revolute' ? 'rotate' : 'translate'}
          space="local"
          showX={false}
          showY={false}
          size={0.9}
          rotationSnap={snap ? 5 * DEG2RAD : null}
          translationSnap={snap ? 1 : null}
          onObjectChange={read}
          onMouseUp={commit}
        />
      )}
    </>
  );
}
