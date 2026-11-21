import { TransformControls } from '@react-three/drei';
import { useMemo, useState, type RefObject } from 'react';
import * as THREE from 'three';
import type { JointMate } from '@core/joints';
import { DEG2RAD } from '@core/math';
import type { Vec3 } from '@core/types';
import { useApp } from '@/state/store';
import { handleTravel } from '@/features/robot/handleTravel';
import { useJointPose } from '@/features/robot/useJointPose';
import { useSetting } from '@/state/settings';

const Z = new THREE.Vector3(0, 0, 1);

/** The gizmo behind the handle; `axis` is set while the cursor is on it. */
export interface Ring {
  axis: string | null;
}

interface JointHandleProps {
  mate: JointMate;
  /** A point on the joint's axis and its direction, in the world. */
  anchor: Vec3;
  axis: Vec3;
  /** Filled with the gizmo, for whoever needs to know that the cursor is on it. */
  ring?: RefObject<Ring | null>;
}

/**
 * The handle of a joint: a ring to turn it, or an arrow to slide it. It only moves the
 * one way the joint allows; the robot follows as a preview and the pose is stored on release.
 */
export function JointHandle({ mate, anchor, axis, ring }: JointHandleProps) {
  const { joint } = mate;
  const snap = useApp((s) => s.snap);
  const snapJoint = useSetting('robot.snapJoint');
  const snapMove = useSetting('robot.snapMove');
  const pose = useJointPose(mate);
  const [pivot, setPivot] = useState<THREE.Group | null>(null);
  const direction = useMemo(() => new THREE.Vector3(...axis).normalize(), [axis]);
  // The pivot's own Z lies along the joint axis, so the gizmo's Z ring / arrow is the joint's one freedom.
  const rest = useMemo(() => new THREE.Quaternion().setFromUnitVectors(Z, direction), [direction]);

  const read = () => {
    if (pivot) pose.show(handleTravel(joint.type, rest, pivot, new THREE.Vector3(...anchor), direction));
  };

  return (
    <>
      {/* The key puts the handle back at rest once the new pose has been stored. */}
      <group key={`${mate.id}:${joint.value}`} ref={setPivot} position={anchor} quaternion={rest} />
      {pivot && (
        <TransformControls
          ref={(gizmo) => {
            // `axis` is a documented property of three's TransformControls; these typings call it private.
            if (ring) ring.current = gizmo as unknown as Ring | null;
          }}
          object={pivot}
          mode={joint.type === 'prismatic' ? 'translate' : 'rotate'}
          space="local"
          showX={false}
          showY={false}
          size={0.9}
          rotationSnap={snap ? snapJoint * DEG2RAD : null}
          translationSnap={snap ? snapMove : null}
          onObjectChange={read}
          onMouseUp={pose.store}
        />
      )}
    </>
  );
}
