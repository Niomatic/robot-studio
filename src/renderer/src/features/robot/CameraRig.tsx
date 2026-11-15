import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { DEG2RAD } from '@core/math';
import type { ViewProjection } from '@core/robotView';
import type { Bounds } from '@core/types';
import { FOV, isParallel, makeCamera, standAt, standoff } from '@/features/robot/projection';

/**
 * Camera pose survives switching workspaces (the canvas is unmounted while another view is open).
 * `position` is where a perspective camera stands for this view: a parallel one is put there too, by its zoom.
 */
export const savedView = { position: new THREE.Vector3(260, -340, 240), target: new THREE.Vector3(0, 0, 20), fitted: false };

/**
 * Keeps the camera between visits and frames `bounds` whenever `fitSignal` changes
 * (and once, the first time there is something to look at). `projection` is which camera
 * the view has (brief 135): changing it swaps the camera and leaves the picture where it was.
 */
export function CameraRig({ bounds, fitSignal, projection }: { bounds: Bounds | null; fitSignal: number; projection: ViewProjection }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const set = useThree((s) => s.set);
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  // The fit that was asked for last and is done: another camera (the other projection) must not frame the view again.
  const framed = useRef(0);

  // The other projection is another camera, looking the way this one looks; the effect below then stands it where the view was.
  useLayoutEffect(() => {
    const { camera: from, size, raycaster } = get();
    if (isParallel(from) === (projection === 'isometric')) return;
    const to = makeCamera(projection, size.width, size.height);
    to.quaternion.copy(from.quaternion);
    raycaster.camera = to;
    set({ camera: to });
  }, [projection, get, set]);

  useEffect(() => {
    if (!controls) return;
    const away = savedView.position.clone().sub(savedView.target);
    standAt(camera, savedView.target, away.clone().normalize(), away.length(), get().size.height);
    controls.target.copy(savedView.target);
    controls.update();
    return () => {
      const back = camera.position.clone().sub(controls.target).normalize();
      savedView.position.copy(controls.target).addScaledVector(back, standoff(camera, controls.target, get().size.height));
      savedView.target.copy(controls.target);
    };
  }, [controls, camera, get]);

  useEffect(() => {
    if (!controls) return;
    const b = boundsRef.current;
    if (fitSignal === 0 ? savedView.fitted || !b : framed.current === fitSignal) return;
    savedView.fitted = true;
    framed.current = fitSignal;
    const center = b ? new THREE.Vector3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2) : new THREE.Vector3(0, 0, 0);
    const radius = b ? Math.max(40, new THREE.Vector3(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]).length() / 2) : 150;
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, -1.3, 0.9);
    dir.normalize();
    standAt(camera, center, dir, (radius / Math.sin((FOV * DEG2RAD) / 2)) * 1.15, get().size.height);
    controls.target.copy(center);
    controls.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal, controls, camera, invalidate, bounds === null]);

  return null;
}
