import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { Feature, Topology } from '@core/solid';
import type { ModuleDef, Vec3 } from '@core/types';
import { useSolid } from '@/three/solidMesh';
import { usePickGeometry } from './wizard/usePickGeometry';
import { needsSourceOutline, outlineSource } from './historyOutline';

/** Dashed source edges locate the original tool or body even where a later operation erased its boundary. */
export function FeatureOutline({ module, features, selected, topology }: {
  module: ModuleDef; features: Feature[]; selected: number[]; topology: Topology;
}) {
  const source = useMemo(() => topology.faceOwners && needsSourceOutline(features, selected, topology.faceOwners)
    ? outlineSource(features, selected) : null, [features, selected, topology]);
  const snapshot = usePickGeometry(source?.steps ?? null, source?.faceOwner != null)?.geometry;
  const mesh = useSolid(module, snapshot?.derived.hash ?? null);
  const points = useMemo(() => {
    if (!mesh || !snapshot || !source) return [];
    const { edges, edgeRanges, faceOwners, faceEdges } = snapshot.topology;
    const selectedEdges = source.faceOwner === null ? edges.map((_, i) => i) : new Set(
      faceOwners?.flatMap((owners, i) => owners.some((owner) => owner.length === 1 && owner[0] === source.faceOwner) ? faceEdges?.[i] ?? [] : []));
    const positions = mesh.edges.getAttribute('position');
    const points: Vec3[] = [];
    for (const edge of selectedEdges) {
      const [start, count] = edgeRanges[edge];
      for (let j = start * 2; j < (start + count) * 2; j++) points.push([positions.getX(j), positions.getY(j), positions.getZ(j)]);
    }
    return points;
  }, [mesh, snapshot, source]);
  if (!points.length) return null;
  const bounds = snapshot!.derived.bounds;
  const dash = Math.max(0.15, Math.hypot(...bounds.max.map((n, i) => n - bounds.min[i])) * .025);
  return <Line segments points={points} color="#428cf4" lineWidth={1.7} dashed dashSize={dash} gapSize={dash * .7}
    transparent opacity={.82} depthTest={false} depthWrite={false} renderOrder={5} raycast={() => {}} />;
}
