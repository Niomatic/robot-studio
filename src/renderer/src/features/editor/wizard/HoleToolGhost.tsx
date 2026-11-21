import { Edges } from '@react-three/drei';
import { Quaternion, Vector3 } from 'three';
import { holeSeatDepth, type HoleFeature } from '@core/solid';
import type { WizardPosition } from './types';

/** Show the bore envelope at pointer speed until the kernel returns the machined faces. */
export function HoleToolGhost({ hole, position }: { hole: HoleFeature; position: WizardPosition }) {
  if (!hole.depth || hole.depth <= 0) return null;
  const radius = hole.diameter / 2;
  const seat = hole.profile && hole.profile.type !== 'tapped' ? hole.profile : undefined;
  const depth = seat ? Math.min(hole.depth, holeSeatDepth(hole.diameter, seat)) : 0;
  const axis = new Vector3(...position.axis).normalize();
  function segment(from: number, to: number, startRadius: number, endRadius: number) {
    if (to <= from) return null;
    return <mesh position-y={(from + to) / 2} renderOrder={9} raycast={() => {}}>
      <cylinderGeometry args={[endRadius, startRadius, to - from, 48]} />
      <meshBasicMaterial color="#e98235" transparent opacity={.22} depthWrite={false} depthTest={false} />
      <Edges color="#cb651c" depthTest={false} raycast={() => {}} />
    </mesh>;
  }
  return <group position={position.at} quaternion={new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis)}>
    {seat && segment(0, depth, seat.diameter / 2, seat.type === 'counterbore' ? seat.diameter / 2 : radius)}
    {segment(depth, hole.depth, radius, radius)}
  </group>;
}
