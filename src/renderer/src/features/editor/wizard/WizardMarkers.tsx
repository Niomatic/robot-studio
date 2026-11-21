import { Quaternion, Vector3 } from 'three';
import type { WizardPosition } from './types';

const Z = new Vector3(0, 0, 1);
const noPick = () => {};

/** These rings only indicate candidate machining positions. Picking still hits the underlying B-rep. */
export function WizardMarkers({ positions, diameter, active, hover }: {
  positions: WizardPosition[]; diameter: number; active: number; hover: WizardPosition | null;
}) {
  const radius = Number.isFinite(diameter) ? Math.max(0.3, diameter / 2) : 1;
  return <>{(hover ? [...positions, hover] : positions).map((p, index) => <mesh key={index} position={p.at}
    quaternion={new Quaternion().setFromUnitVectors(Z, new Vector3(...p.axis).normalize().negate())} renderOrder={20} raycast={noPick}>
    <ringGeometry args={[radius * .88, radius * 1.06, 48]} />
    <meshBasicMaterial color={index === positions.length ? '#fd982e' : index === active ? '#39d7af' : '#4599ec'} transparent opacity={0.9} depthWrite={false} depthTest={false} side={2} />
  </mesh>)}</>;
}
