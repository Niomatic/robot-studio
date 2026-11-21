import { Edges } from '@react-three/drei';
import { DoubleSide, Quaternion, Vector3 } from 'three';
import { v3 } from '@core/math';
import type { PrimitiveTool } from './featurePlacement';

/** Follow the pointer with the primitive only. The boolean is computed after the location is chosen. */
export function PlacementGhost({ shape }: { shape: PrimitiveTool }) {
  const color = shape.mode === 'cut' ? '#ee854b' : '#1caf9f';
  const position = v3(shape.op === 'cylinder' ? shape.base ?? [0, 0, 0] : shape.center ?? [0, 0, 0]);
  const rotation = new Quaternion();
  if (shape.op === 'cylinder') {
    const axis = v3(shape.axis ?? [0, 0, 1]).normalize();
    rotation.setFromUnitVectors(new Vector3(0, 1, 0), axis);
    position.addScaledVector(axis, shape.height / 2);
  }
  return <mesh position={position} quaternion={rotation} renderOrder={8} raycast={() => {}}>
    {shape.op === 'box' ? <boxGeometry args={shape.size} /> : shape.op === 'sphere' ?
      <sphereGeometry args={[shape.radius, 36, 24]} /> : <cylinderGeometry args={[shape.radius, shape.radius, shape.height, 48]} />}
    <meshBasicMaterial color={color} transparent opacity={.34} depthWrite={false} depthTest={false} side={DoubleSide}/>
    <Edges color={color} raycast={() => {}} />
  </mesh>;
}
