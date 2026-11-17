import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { PerspectiveCamera, Sphere, Vector3 } from 'three';
import { boardSceneBounds, type Board3DScene } from './board3d';
import { clipPlanes, fitBoardCamera, type Pcb3DView } from './boardCameraFit';

export type { Pcb3DView } from './boardCameraFit';
const views = new Map<string, { position: Vector3; target: Vector3; preset: Pcb3DView; revision: number; near: number; far: number }>();

/** Each project/board keeps its own camera while the inactive 3D canvas is unmounted. */
export function BoardCamera({ scene, cameraKey, view, viewRevision }: { scene: Board3DScene; cameraKey: string; view: Pcb3DView; viewRevision: number }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const controls = useThree((state) => state.controls) as unknown as { target: Vector3; update(): void } | null;
  const invalidate = useThree((state) => state.invalidate);
  const current = useRef(scene), applied = useRef<{ key: string; cameraKey: string; controls: typeof controls } | null>(null); current.current = scene;
  // What has to stay between the clipping planes: the board with its parts, and the floor it casts its shadow on.
  const reach = useMemo(() => { const bounds = boardSceneBounds(scene), sphere = new Sphere(); sphere.setFromPoints([new Vector3(...bounds.min), new Vector3(...bounds.max)]); return sphere; }, [scene]);
  // The planes follow the camera: framed once, a far plane left behind cut the back of the board off as it was zoomed out.
  useFrame(() => {
    const { near, far } = clipPlanes(camera.position.distanceTo(reach.center), reach.radius);
    if (Math.abs(camera.near - near) > near * 1e-3 || Math.abs(camera.far - far) > far * 1e-3) { camera.near = near; camera.far = far; camera.updateProjectionMatrix(); }
  });
  useEffect(() => {
    if (!controls) return;
    const key = JSON.stringify([cameraKey, view, viewRevision, scene.width, scene.height, scene.thickness]);
    const save = () => { views.set(cameraKey, { position: camera.position.clone(), target: controls.target.clone(), preset: view, revision: viewRevision, near: camera.near, far: camera.far }); };
    if (applied.current?.key === key && applied.current.controls === controls) return save;
    const saved = views.get(cameraKey);
    if ((applied.current?.cameraKey !== cameraKey || applied.current.controls !== controls) && saved?.preset === view && saved.revision === viewRevision) {
      camera.position.copy(saved.position); controls.target.copy(saved.target);
      camera.near = saved.near; camera.far = saved.far;
    } else {
      const fit = fitBoardCamera(boardSceneBounds(current.current), view, camera.fov, camera.aspect);
      camera.position.copy(fit.position); controls.target.copy(fit.target);
      camera.near = fit.near; camera.far = fit.far;
    }
    applied.current = { key, cameraKey, controls }; camera.updateProjectionMatrix(); controls.update(); invalidate();
    return save;
  }, [cameraKey, view, viewRevision, controls, camera, invalidate, scene.width, scene.height, scene.thickness]);
  return null;
}
