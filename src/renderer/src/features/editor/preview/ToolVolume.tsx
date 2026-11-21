import { useThree } from '@react-three/fiber';
import { DoubleSide, GreaterDepth, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import type { Feature } from '@core/solid';
import { DEG2RAD } from '@core/math';
import type { SolidGeometry } from '@/three/solidMesh';

/** Two edge passes keep the cutter legible where it passes through the stock. */
export function ToolVolume({ solid, cut }: { solid: SolidGeometry; cut: boolean }) {
  const color = cut ? '#ed8842' : '#13ae9b';
  return <>
    <mesh geometry={solid.faces.geometry} renderOrder={4} raycast={() => {}}>
      <meshLambertMaterial color={color} emissive={color} emissiveIntensity={.18} transparent opacity={.6} depthWrite={false} polygonOffset polygonOffsetFactor={-1} side={DoubleSide} />
    </mesh>
    <lineSegments geometry={solid.edges} renderOrder={6} raycast={() => {}}><lineBasicMaterial color={cut ? '#b64c15' : '#08786d'} /></lineSegments>
    <lineSegments geometry={solid.edges} renderOrder={5} raycast={() => {}}>
      <lineBasicMaterial color={color} transparent opacity={.55} depthWrite={false} depthFunc={GreaterDepth} />
    </lineSegments>
  </>;
}

/** Display the exact stock mesh in its proposed pose while the kernel replays later operations. */
export function MovingStock({ feature, solid }: { feature: Extract<Feature, { op: 'translate' | 'rotate' }>; solid: SolidGeometry }) {
  const rotation = new Quaternion();
  const position = new Vector3();
  if (feature.op === 'translate') position.fromArray(feature.by);
  else {
    const pivot = new Vector3(...(feature.about ?? [0, 0, 0]));
    rotation.setFromAxisAngle(new Vector3(...(feature.axis ?? [0, 0, 1])).normalize(), feature.angle * DEG2RAD);
    position.copy(pivot).sub(pivot.clone().applyQuaternion(rotation));
  }
  return <group position={position} quaternion={rotation}><ToolVolume solid={solid} cut={false} /></group>;
}

type PlanePick = (point: Vec3, normal: Vec3, triangle: undefined, mmPerPixel: number) => void;
export function PlacementPlane({ onPlace, onHover }: { onPlace: PlanePick; onHover: PlanePick }) {
  const { viewport, camera, size } = useThree();
  const scaleAt = (point: Vector3) => viewport.getCurrentViewport(camera, point).width / size.width;
  return <mesh onPointerMove={(e) => { if (!e.buttons) onHover(e.point.toArray(), [0, 0, 1], undefined, scaleAt(e.point)); }} onClick={(e) => {
    if (e.button === 0 && e.delta <= 4) { e.stopPropagation(); onPlace(e.point.toArray(), [0, 0, 1], undefined, scaleAt(e.point)); }
  }}><planeGeometry args={[100000, 100000]} /><meshBasicMaterial colorWrite={false} depthWrite={false} side={DoubleSide} /></mesh>;
}
