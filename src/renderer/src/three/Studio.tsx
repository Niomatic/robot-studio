import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import type { Bounds, Theme } from '@core/types';
import { Softboxes } from '@/three/Scene';
import { STUDIO } from '@/three/theme';

/**
 * The studio of the realistic display (brief 135): soft panels all round for the
 * reflections, one key light that throws the shadows, and a floor that shows them.
 * `bounds` is what stands in it: the light and its shadow are fitted to that. `slide` is how
 * far the ground has moved under a driven robot, which is kept in the middle: the floor then
 * shows tiles that slide with it, or a robot walking forward would seem to tread in place. `floor` is the height of the
 * floor: a robot stands on z = 0, a circuit board (brief 160) lies on whatever is lowest under it.
 */
export function RealisticStudio({ theme, bounds, slide, floor = 0 }: { theme: Theme; bounds: Bounds | null; slide?: [number, number]; floor?: number }) {
  const c = STUDIO[theme];
  const target = useMemo(() => new THREE.Object3D(), []);
  const { centre, reach } = useMemo(() => {
    if (!bounds) return { centre: [0, 0, 0] as [number, number, number], reach: 300 };
    const [min, max] = [bounds.min, bounds.max];
    // Half the diagonal, and room for limbs that move out of the pose the robot was measured in.
    return { centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as [number, number, number], reach: Math.max(120, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * 0.75) };
  }, [bounds]);
  return (
    <>
      <hemisphereLight args={['#ffffff', '#3a3f4a', 0.55]} />
      <primitive object={target} position={centre} />
      {/* A coarse shadow map blurred wide: soft edges rather than sharp ones. */}
      <directionalLight
        target={target}
        position={[centre[0] + reach * 0.9, centre[1] - reach * 1.3, centre[2] + reach * 2.4]}
        intensity={1.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={7}
        shadow-intensity={0.85}
        shadow-bias={-0.0004}
        shadow-normalBias={0.5}
      >
        <orthographicCamera attach="shadow-camera" args={[-reach, reach, reach, -reach, 1, reach * 6]} />
      </directionalLight>
      <directionalLight position={[centre[0] - reach * 2, centre[1] + reach * 1.5, centre[2] + reach]} intensity={0.35} />
      <Softboxes theme={theme} background="#20242c" resolution={512} intensity={1.3} />
      {/* The floor: lit where the robot stands, and fading into the backdrop all round. */}
      <mesh position={[centre[0], centre[1], floor - 0.05]} receiveShadow>
        <circleGeometry args={[reach * 6, 64]} />
        <meshStandardMaterial color={c.floor} roughness={0.92} metalness={0} transparent alphaMap={FADE} depthWrite={false} />
      </mesh>
      {slide && <FloorTiles centre={[centre[0], centre[1], floor]} radius={reach * 6} slide={slide} />}
    </>
  );
}

/** The side of one floor tile, in millimetres. */
const TILE = 100;

/** The seams of the floor's tiles, just above it and fading out with it. */
function FloorTiles({ centre, radius, slide }: { centre: [number, number, number]; radius: number; slide: [number, number] }) {
  const seams = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d')!;
    g.fillStyle = 'rgba(0, 0, 0, 0.32)';
    g.fillRect(0, 0, 128, 3);
    g.fillRect(0, 0, 3, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }, []);
  useEffect(() => () => seams.dispose(), [seams]);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const repeat = (2 * radius) / TILE;
    seams.repeat.set(repeat, repeat);
    // Moving the texture by one unit moves its seams one tile the other way.
    seams.offset.set(-slide[0] / TILE, -slide[1] / TILE);
    invalidate();
  }, [seams, radius, slide, invalidate]);
  return (
    <mesh position={[centre[0], centre[1], centre[2] - 0.04]} receiveShadow>
      <circleGeometry args={[radius, 64]} />
      <meshStandardMaterial map={seams} roughness={0.92} metalness={0} transparent alphaMap={FADE} depthWrite={false} />
    </mesh>
  );
}

/** Opaque in the middle, gone at the rim: what makes a disc a floor without an edge. */
const FADE = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.16, '#fff');
  fade.addColorStop(0.5, '#777');
  fade.addColorStop(1, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
})();

/**
 * Ambient occlusion that sees only what is solid. three's pass hides lines and points
 * while it reads the scene; this also hides what is see-through or drawn over everything
 * (ghosted parts, handles, markers, the fading floor), which would darken the picture
 * as if it were solid.
 * shortcut: overrides a method three keeps to itself (r187); if a new three renames it, the markers get a dark rim — check the realistic display after upgrading three.
 */
class SolidAO extends GTAOPass {
  _overrideVisibility(): void {
    const cache = (this as unknown as { _visibilityCache: THREE.Object3D[] })._visibilityCache;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      const flat = material && !Array.isArray(material) && (material.transparent || !material.depthWrite || !material.depthTest);
      if ((o as THREE.Line).isLine || (o as THREE.Points).isPoints || flat) {
        o.visible = false;
        cache.push(o);
      }
    });
  }
}

/** How far a surface looks, in millimetres, for what shades it: a robot's gaps are wider than a board's. */
export interface Occlusion { radius: number; thickness: number; scale: number; denoise: number }
/** The gap between two plates, a screw head on its seat. */
const ROBOT_AO: Occlusion = { radius: 16, thickness: 1.6, scale: 1.25, denoise: 6 };

/**
 * Draws the view. Plainly, or — realistic — through a pass that darkens where surfaces
 * meet and lie close (ambient occlusion), which is most of what makes a picture look
 * rendered. The view's gizmo draws after it (its renderPriority is 2).
 */
export function ViewRender({ realistic, ao = ROBOT_AO }: { realistic: boolean; ao?: Occlusion }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const composer = useMemo(() => {
    if (!realistic) return null;
    // Smoothed edges, as the plain view has them.
    const made = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    made.addPass(new RenderPass(scene, camera));
    const pass = new SolidAO(scene, camera);
    pass.updateGtaoMaterial({ radius: ao.radius, distanceExponent: 1.3, thickness: ao.thickness, scale: ao.scale, samples: 16 });
    pass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: ao.denoise, rings: 2, samples: 16 });
    made.addPass(pass);
    made.addPass(new OutputPass());
    return made;
  }, [realistic, gl, scene, camera, ao]);

  useEffect(() => {
    composer?.setPixelRatio(dpr);
    composer?.setSize(size.width, size.height);
  }, [composer, size.width, size.height, dpr]);
  useEffect(
    () => () => {
      composer?.passes.forEach((pass) => pass.dispose());
      composer?.dispose();
    },
    [composer],
  );

  useFrame(() => {
    if (composer) composer.render();
    else gl.render(scene, camera);
  }, 1);
  return null;
}
