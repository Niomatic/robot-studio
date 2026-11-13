import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { DEG2RAD } from '@core/math';
import type { Bounds } from '@core/types';

/** Camera pose survives switching workspaces (the canvas is unmounted while another view is open). */
export const savedView = { position: new THREE.Vector3(260, -340, 240), target: new THREE.Vector3(0, 0, 20), fitted: false };

/**
 * Keeps the camera between visits and frames `bounds` whenever `fitSignal` changes
 * (and once, the first time there is something to look at).
 */
export function CameraRig({ bounds, fitSignal }: { bounds: Bounds | null; fitSignal: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const invalidate = useThree((s) => s.invalidate);
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;

  useEffect(() => {
    if (!controls) return;
    camera.position.copy(savedView.position);
    controls.target.copy(savedView.target);
    controls.update();
    return () => {
      savedView.position.copy(camera.position);
      savedView.target.copy(controls.target);
    };
  }, [controls, camera]);

  useEffect(() => {
    if (!controls) return;
    const b = boundsRef.current;
    if (fitSignal === 0 && (savedView.fitted || !b)) return;
    savedView.fitted = true;
    const center = b ? new THREE.Vector3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2) : new THREE.Vector3(0, 0, 0);
    const radius = b ? Math.max(40, new THREE.Vector3(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]).length() / 2) : 150;
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, -1.3, 0.9);
    dir.normalize();
    camera.position.copy(center).addScaledVector(dir, (radius / Math.sin((camera.fov * DEG2RAD) / 2)) * 1.15);
    controls.target.copy(center);
    controls.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal, controls, camera, invalidate, bounds === null]);

  return null;
}
