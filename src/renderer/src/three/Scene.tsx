import { Environment, Lightformer } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { ModuleDef, Theme } from '@core/types';
import { MATERIALS, MATERIALS_GHOST, PORT_COLORS, buildModule } from '@/three/build';
import { EDGE_MATERIAL, useSolid } from '@/three/solidMesh';
import { SCENE } from '@/three/theme';

/** Studio lighting built from light panels (no network HDRI), so metal parts get real reflections. */
export function StudioLights({ theme = 'dark' }: { theme?: Theme }) {
  const c = SCENE[theme];
  return (
    <>
      <hemisphereLight args={[c.sky, c.ground, theme === 'dark' ? 0.55 : 0.75]} />
      <directionalLight position={[300, -400, 600]} intensity={1.5} />
      <directionalLight position={[-400, 300, 200]} intensity={0.45} />
      {/* Drawn once; a new theme is a new set of reflections. */}
      <Environment key={theme} resolution={256} frames={1}>
        <color attach="background" args={[c.reflections]} />
        <Lightformer form="rect" intensity={3.2} position={[0, 0, 12]} rotation={[0, 0, 0]} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[12, -4, 3]} rotation={[0, -Math.PI / 2, 0]} scale={[12, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[-12, 5, 2]} rotation={[0, Math.PI / 2, 0]} scale={[12, 6, 1]} color="#bcd3ff" />
        <Lightformer form="rect" intensity={0.8} position={[0, 12, 1]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 5, 1]} />
        <Lightformer form="rect" intensity={0.5} position={[0, -12, 1]} rotation={[-Math.PI / 2, 0, 0]} scale={[14, 5, 1]} color="#ffe2c4" />
      </Environment>
    </>
  );
}

/** Ground grid on the XY plane (Z-up): 10 mm cells, heavier lines every 100 mm. */
/** `slide` moves the ground under a robot that is kept in the middle of the view (mm, in X and Y): the lines repeat every 100 mm, so the grid never runs out. */
export function GroundGrid({ size = 2000, theme = 'dark', slide }: { size?: number; theme?: Theme; slide?: [number, number] }) {
  const c = SCENE[theme];
  return (
    <group rotation={[Math.PI / 2, 0, 0]} position={slide ? [slide[0] % 100, slide[1] % 100, 0] : [0, 0, 0]}>
      <gridHelper args={[size, size / 10, c.gridMinor, c.gridMinor]} position={[0, -0.02, 0]} />
      <gridHelper args={[size, size / 100, c.gridMajor, c.gridMajor]} position={[0, -0.01, 0]} />
    </group>
  );
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const O = new THREE.Vector3(0, 0, 0);

export function OriginTriad({ length = 40 }: { length?: number }) {
  return (
    <group>
      <arrowHelper args={[X, O, length, '#ff6b6b', length * 0.16, length * 0.07]} />
      <arrowHelper args={[Y, O, length, '#51cf66', length * 0.16, length * 0.07]} />
      <arrowHelper args={[Z, O, length, '#4c8dff', length * 0.16, length * 0.07]} />
    </group>
  );
}

/**
 * The meshes of one module, in module space: the kernel's solid with its feature edges
 * when the module has one and it has arrived, the quick primitive shape otherwise.
 */
export function ModuleMeshes({ def, materials = MATERIALS }: { def: ModuleDef; materials?: typeof MATERIALS }) {
  const solid = useSolid(def);
  const built = useMemo(() => (solid ? [solid.faces] : buildModule(def)), [def, solid]);
  return (
    <>
      {built.map((m) => (
        <mesh key={m.material} geometry={m.geometry} material={materials[m.material]} />
      ))}
      {solid && materials !== MATERIALS_GHOST && <lineSegments geometry={solid.edges} material={EDGE_MATERIAL} />}
    </>
  );
}

/** Markers for a module's mechanical ports: a dot at the port and an arrow along its axis. */
export function PortMarkers({ def, scale = 1 }: { def: ModuleDef; scale?: number }) {
  const markers = useMemo(
    () =>
      (def.ports ?? []).map((p) => ({
        id: p.id,
        color: PORT_COLORS[p.kind] ?? '#ffffff',
        position: new THREE.Vector3(...p.position),
        axis: new THREE.Vector3(...p.axis).normalize(),
      })),
    [def],
  );
  return (
    <>
      {markers.map((m) => (
        <group key={m.id}>
          <mesh position={m.position} renderOrder={10}>
            <sphereGeometry args={[1.3 * scale, 14, 10]} />
            <meshBasicMaterial color={m.color} depthTest={false} transparent opacity={0.95} />
          </mesh>
          <arrowHelper args={[m.axis, m.position, 9 * scale, m.color, 3 * scale, 1.6 * scale]} />
        </group>
      ))}
    </>
  );
}
