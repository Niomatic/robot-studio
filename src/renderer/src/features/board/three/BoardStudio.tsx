import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Object3D, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Theme } from '@core/types';
import { PCB_STUDIO } from '@/three/theme';
import { boardSceneBounds, type Board3DScene } from './board3d';
import { boardStudio } from './studioRig';

/** A local image-based light field; no HDR downloads or work on idle frames. */
export function BoardStudio({ board, theme }: { board: Board3DScene; theme: Theme }) {
  const { gl, scene, invalidate } = useThree();
  const rig = useMemo(() => boardStudio(boardSceneBounds(board)), [board]);
  const target = useMemo(() => { const object = new Object3D(); object.position.set(...rig.center); return object; }, [rig]);
  const palette = PCB_STUDIO[theme];
  useEffect(() => {
    const room = new RoomEnvironment(), generator = new PMREMGenerator(gl);
    const environment = generator.fromScene(room, .04);
    room.dispose(); generator.dispose();
    const previous = scene.environment, intensity = scene.environmentIntensity;
    scene.environment = environment.texture; scene.environmentIntensity = .8; invalidate();
    return () => { scene.environment = previous; scene.environmentIntensity = intensity; environment.dispose(); };
  }, [gl, scene, invalidate]);
  return <>
    <hemisphereLight intensity={.55} args={[palette.sky, palette.ground]} />
    <primitive object={target} />
    <directionalLight position={rig.keyPosition} target={target} intensity={2.1} castShadow
      shadow-mapSize={[2048, 2048]} shadow-camera-left={-rig.extent} shadow-camera-right={rig.extent} shadow-camera-top={rig.extent} shadow-camera-bottom={-rig.extent} shadow-camera-near={rig.near} shadow-camera-far={rig.far} shadow-normalBias={.02} shadow-bias={-.00003} shadow-radius={3} />
    <directionalLight position={[rig.span, rig.span * .6, rig.span * .5]} intensity={.45} />
    <mesh position={[rig.center[0], rig.center[1], rig.floor]} receiveShadow raycast={() => {}}>
      <planeGeometry args={[rig.span * 5, rig.span * 5]} />
      <shadowMaterial transparent opacity={.22} color={palette.shadow} depthWrite={false} />
    </mesh>
  </>;
}
