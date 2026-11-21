import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import type { Topology } from '@core/solid';
import type { SolidGeometry } from '@/three/solidMesh';
import { boreRims } from './featureFaces';
import { edgeRaycast } from './edgeRaycast';

export function BoreRimTargets({ solid, topology, onHover, onPick }: {
  solid: SolidGeometry; topology: Topology; onHover(face: number | null): void; onPick(face: number): void;
}) {
  const height = useThree((s) => s.size.height);
  const target = useMemo(() => {
    const points: number[] = [], faceBySegment: number[] = [];
    const source = solid.edges.getAttribute('position');
    for (const [edge, face] of boreRims(topology)) {
      const [start, count] = topology.edgeRanges[edge];
      for (let j = start * 2; j < (start + count) * 2; j++) {
        points.push(source.getX(j), source.getY(j), source.getZ(j));
        if (j % 2 === 0) faceBySegment.push(face);
      }
    }
    if (!points.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    return { geometry, faceBySegment, occluder: new Mesh(solid.faces.geometry) };
  }, [solid, topology]);
  useEffect(() => () => target?.geometry.dispose(), [target]);
  if (!target) return null;
  const faceAt = (index?: number) => index === undefined ? undefined : target.faceBySegment[Math.floor(index / 2)];
  return <lineSegments geometry={target.geometry} raycast={edgeRaycast(target.occluder, height, 3.5, true)}
    onPointerMove={(e) => {
      const face = faceAt(e.index);
      if (!e.buttons && face !== undefined) { e.stopPropagation(); onHover(face); }
    }} onPointerOut={() => onHover(null)} onClick={(e) => {
      const face = faceAt(e.index);
      if (e.button === 0 && e.delta <= 4 && face !== undefined) { e.stopPropagation(); onPick(face); }
    }}>
    <lineBasicMaterial depthWrite={false} colorWrite={false} />
  </lineSegments>;
}
