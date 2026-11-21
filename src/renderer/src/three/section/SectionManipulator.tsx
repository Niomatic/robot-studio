import { useThree } from '@react-three/fiber';
import { useEffectEvent, useLayoutEffect, useMemo, useRef } from 'react';
import { DoubleSide, Group, Quaternion, Vector3 } from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { useApp } from '@/state/store';

const Z = new Vector3(0, 0, 1);
const OUTLINE = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);

interface SectionManipulatorProps {
  origin: Vector3;
  orientation: Quaternion;
  offsetDirection: Vector3;
  offset: number;
  size: number;
  mode: 'translate' | 'rotate';
  onOffset(offset: number): void;
  onRotation(orientation: Quaternion): void;
  onDragEnd?(): void;
}

/** The guide follows the actual cut. The arrow follows the chosen offset reference. */
export function SectionManipulator({ origin, orientation, offsetDirection, offset, size, mode, onOffset, onRotation, onDragEnd }: SectionManipulatorProps) {
  const theme = useApp((s) => s.theme);
  const color = useMemo(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), [theme]);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const get = useThree((s) => s.get);
  const gizmo = useMemo(() => new TransformControls(camera), [camera]);
  const pivot = useMemo(() => new Group(), []);
  const drag = useRef<{ origin: Vector3; direction: Vector3; offset: number; restoreOrbit(): void } | null>(null);
  const translate = mode === 'translate';

  const begin = useEffectEvent(() => {
    const orbit = get().controls as { enabled: boolean } | null;
    const enabled = orbit?.enabled;
    if (orbit) orbit.enabled = false;
    drag.current = {
      origin: pivot.position.clone(), direction: offsetDirection.clone(), offset,
      restoreOrbit() { if (orbit && enabled !== undefined) orbit.enabled = enabled; },
    };
  });
  const follow = useEffectEvent(() => {
    const start = drag.current;
    if (!start) return;
    if (translate) onOffset(start.offset + pivot.position.clone().sub(start.origin).dot(start.direction));
    else onRotation(pivot.quaternion.clone());
  });
  const finish = useEffectEvent(() => {
    drag.current?.restoreOrbit();
    drag.current = null;
    onDragEnd?.();
  });

  useLayoutEffect(() => {
    const touchAction = canvas.style.touchAction;
    const cancel = () => gizmo.pointerUp(null);
    const draw = () => invalidate();
    gizmo.connect(canvas);
    gizmo.attach(pivot);
    gizmo.addEventListener('change', draw);
    gizmo.addEventListener('mouseDown', begin);
    gizmo.addEventListener('objectChange', follow);
    gizmo.addEventListener('mouseUp', finish);
    canvas.addEventListener('lostpointercapture', cancel);
    return () => {
      canvas.removeEventListener('lostpointercapture', cancel);
      gizmo.removeEventListener('change', draw);
      gizmo.removeEventListener('mouseDown', begin);
      gizmo.removeEventListener('objectChange', follow);
      gizmo.removeEventListener('mouseUp', finish);
      drag.current?.restoreOrbit();
      drag.current = null;
      gizmo.pointerUp(null);
      gizmo.detach();
      gizmo.dispose();
      canvas.style.touchAction = touchAction;
    };
  }, [canvas, gizmo, invalidate, pivot]);

  useLayoutEffect(() => {
    gizmo.mode = mode;
    gizmo.space = translate ? 'local' : 'world';
    gizmo.showX = gizmo.showY = !translate;
    gizmo.size = 0.85;
  }, [gizmo, mode, translate]);

  useLayoutEffect(() => {
    if (drag.current) return;
    pivot.position.copy(origin);
    if (translate) pivot.quaternion.setFromUnitVectors(Z, offsetDirection);
    else pivot.quaternion.copy(orientation);
    pivot.updateMatrixWorld();
    invalidate();
  }, [invalidate, offsetDirection, orientation, origin, pivot, translate]);

  return (
    <>
      <group position={origin} quaternion={orientation} scale={size}>
        <mesh renderOrder={10} raycast={() => null}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color={color} side={DoubleSide} transparent opacity={0.11} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
        <lineLoop renderOrder={11} raycast={() => null}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[OUTLINE, 3]} /></bufferGeometry>
          <lineBasicMaterial color={color} transparent opacity={0.85} depthWrite={false} />
        </lineLoop>
      </group>
      <primitive object={pivot} />
      <primitive object={gizmo.getHelper()} />
    </>
  );
}
