import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Box, CircuitBoard, Rotate3d } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { boundsSize, geometryBounds } from '@core/geometry';
import { DEG2RAD } from '@core/math';
import type { Bounds, ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { ModuleMeshes, StudioLights } from '@/three/Scene';
import { FootprintPreview } from '@/features/library/FootprintPreview';

/** From where the part is looked at first: the front-right, a little from above. */
const FROM = new THREE.Vector3(1, -1.25, 0.8).normalize();
const UP = new THREE.Vector3(0, 0, 1);

/**
 * Looks at the whole part whenever it is another part, from just far enough that its box fills the
 * picture: a flat plate is brought as close as a cube, which a sphere round it would not allow.
 */
function Framing({ bounds }: { bounds: Bounds }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!controls) return;
    const size = boundsSize(bounds);
    const radius = Math.max(2, Math.hypot(size[0], size[1], size[2]) / 2);
    const center = new THREE.Vector3((bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, (bounds.min[2] + bounds.max[2]) / 2);
    const right = new THREE.Vector3().crossVectors(UP, FROM).normalize();
    const up = new THREE.Vector3().crossVectors(FROM, right);
    const tanV = Math.tan((camera.fov * DEG2RAD) / 2);
    // The distance at which every corner of the box is inside the picture, across and up.
    let distance = 0;
    for (const x of [bounds.min[0], bounds.max[0]]) {
      for (const y of [bounds.min[1], bounds.max[1]]) {
        for (const z of [bounds.min[2], bounds.max[2]]) {
          const corner = new THREE.Vector3(x, y, z).sub(center);
          distance = Math.max(distance, corner.dot(FROM) + Math.abs(corner.dot(right)) / (tanV * aspect), corner.dot(FROM) + Math.abs(corner.dot(up)) / tanV);
        }
      }
    }
    camera.position.copy(center).addScaledVector(FROM, Math.max(distance, 4) * 1.18);
    camera.near = radius / 50;
    camera.far = radius * 80;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
    invalidate();
  }, [bounds, camera, controls, aspect, invalidate]);
  return null;
}

/**
 * The part by itself, to turn and look at: the first thing its details show (brief 129).
 * Drawn only when something changes; the wheel is left to the panel, which scrolls.
 */
export function PartHero({ def }: { def: ModuleDef }) {
  const [board, setBoard] = useState(false);
  // A part that is soldered to a board can be looked at as its footprint, as the PCB draws it (brief 166, S3g): one square button.
  const pads = def.footprint?.pads?.length ?? 0;
  if (board && pads) return (
    <div className="dt-hero dt-hero-board">
      <FootprintPreview def={def} />
      <span className="dt-hero-caption">{def.footprint?.name ? `${def.footprint.name} · ` : ''}{pads} pad{pads === 1 ? '' : 's'}, to scale</span>
      <BoardSwitch on={true} flip={() => setBoard(false)} />
    </div>
  );
  return <PartIn3D def={def} board={pads ? () => setBoard(true) : undefined} />;
}

/** The square button on the picture: the footprint on the board, and back to the part in 3D. */
function BoardSwitch({ on, flip }: { on: boolean; flip(): void }) {
  return <button type="button" className={`dt-hero-switch ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? 'Show it in 3D again' : 'Show its footprint, as the PCB draws it'} title={on ? 'Its footprint on the board — click to turn it in 3D again' : 'Turning in 3D — click for its footprint, as the PCB draws it'} onClick={flip}>{on ? <Box size={15} /> : <CircuitBoard size={15} />}</button>;
}

function PartIn3D({ def, board }: { def: ModuleDef; board?: () => void }) {
  const theme = useApp((s) => s.theme);
  const bounds = useMemo(() => def.solid?.derived?.bounds ?? geometryBounds(def.geometry), [def]);
  return (
    <div className="dt-hero" title="Drag to turn it">
      <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, alpha: true }} camera={{ position: [100, -125, 80], up: [0, 0, 1], fov: 30, near: 0.5, far: 50000 }}>
        <StudioLights theme={theme} />
        <ModuleMeshes def={def} />
        <OrbitControls makeDefault enablePan={false} enableZoom={false} enableDamping dampingFactor={0.14} />
        <Framing bounds={bounds} />
      </Canvas>
      <span className="dt-hero-hint">
        <Rotate3d size={12} /> Drag to turn
      </span>
      {board && <BoardSwitch on={false} flip={board} />}
    </div>
  );
}
