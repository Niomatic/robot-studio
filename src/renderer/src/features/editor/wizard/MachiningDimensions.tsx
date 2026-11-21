import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { v3 } from '@core/math';
import type { Topology } from '@core/solid';
import { DimensionGrip } from '../preview/DimensionGrip';
import { useDimensionSnap } from '../preview/DimensionSnapControl';
import type { WizardFeature, WizardPosition } from './types';

function boreRun(p: WizardPosition, topology: Topology | undefined, faces: number[]) {
  const axis = v3(p.axis).normalize();
  let depth = 0;
  for (const index of faces) {
    const face = topology?.faces[index];
    if (!face?.hole || !face.rims || Math.abs(v3(face.axis).dot(axis)) < .99999) continue;
    const delta = v3(face.rims[0]).sub(v3(p.at));
    if (delta.clone().cross(axis).length() > .002) continue;
    for (const rim of face.rims) depth = Math.max(depth, v3(rim).sub(v3(p.at)).dot(axis));
  }
  return depth > .001 ? depth : undefined;
}

export function MachiningDimensions({ value, position, topology, faces, onChange, onDrag }: {
  value: WizardFeature; position: WizardPosition; topology?: Topology; faces: number[];
  onChange(feature: WizardFeature): void; onDrag(active: boolean): void;
}) {
  const snap = useDimensionSnap();
  const camera = useThree((s) => s.camera);
  const { at, axis } = position;
  const common = { origin: at, axis, snap, onDrag, color: '#ad5617' };
  if (value.op === 'externalThread') return <DimensionGrip {...common} label="Thread length" value={value.length}
    onChange={(length) => { if (length > 0) onChange({ ...value, length }); }} />;
  const profile = value.profile?.type === 'tapped' ? value.profile : undefined;
  const depth = value.depth ?? boreRun(position, topology, faces);
  const inward = v3(axis).normalize();
  const offset = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  offset.addScaledVector(inward, -offset.dot(inward));
  if (offset.lengthSq() < .001) offset.setFromMatrixColumn(camera.matrixWorld, 1);
  offset.normalize().multiplyScalar(Math.max(value.diameter * 1.5, 5));
  return <>
    {depth !== undefined && <DimensionGrip {...common} alwaysShow label="Hole depth" value={depth}
      onChange={(next) => { if (next > 0) onChange({ ...value, depth: Math.max(next, profile?.depth ?? 0) }); }} />}
    {profile?.depth !== undefined && <DimensionGrip {...common} color="#186fa3" label="Thread depth" value={profile.depth} offset={offset.toArray()}
      onChange={(next) => { if (next > 0) onChange({ ...value, profile: { ...profile, depth: Math.min(next, depth ?? Infinity) } }); }} />}
  </>;
}
