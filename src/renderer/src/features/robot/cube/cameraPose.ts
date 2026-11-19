import { useFrame } from '@react-three/fiber';
import { useEffect, useSyncExternalStore } from 'react';
import { Vector3 } from 'three';
import { isParallel } from '@/features/robot/projection';

/**
 * How the 3D view of this window is turned, for the view cube (brief 186): the camera's quaternion, whether the
 * view is parallel, and where on the view (px) the point it looks at is — where the big cube stands. Written by
 * `CameraPoseSync` inside the canvas on a frame in which the camera moved; read by any cube, also one in a menu.
 */
export interface CameraPose {
  q: [number, number, number, number];
  parallel: boolean;
  center: { x: number; y: number };
  width: number;
  height: number;
}

let pose: CameraPose | null = null;
const listeners = new Set<() => void>();
const set = (next: CameraPose | null) => {
  pose = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useCameraPose = (): CameraPose | null => useSyncExternalStore(subscribe, () => pose);

const near = (a: number, b: number, d: number) => Math.abs(a - b) < d;
const same = (a: CameraPose | null, b: CameraPose) =>
  !!a && a.parallel === b.parallel && a.width === b.width && a.height === b.height && a.q.every((n, i) => near(n, b.q[i], 1e-5)) && near(a.center.x, b.center.x, 0.5) && near(a.center.y, b.center.y, 0.5);

/** In the canvas: tells the cubes how the camera stands, after the controls have moved it, only when it did. */
export function CameraPoseSync() {
  useEffect(() => () => set(null), []);
  useFrame(({ camera, controls, size }) => {
    const target = (controls as unknown as { target?: Vector3 } | null)?.target ?? new Vector3();
    camera.updateMatrixWorld();
    const p = target.clone().project(camera);
    const next: CameraPose = {
      q: [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w],
      parallel: isParallel(camera),
      center: { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height },
      width: size.width,
      height: size.height,
    };
    if (!same(pose, next)) set(next);
  });
  return null;
}
