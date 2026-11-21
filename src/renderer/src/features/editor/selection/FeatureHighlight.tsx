import { Line } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, GreaterDepth } from 'three';
import type { Topology } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { SolidGeometry } from '@/three/solidMesh';

/** An overlay owns its buffers. Disposing it must never dispose the cached body shared by other views. */
function faceGeometry(source: BufferGeometry, ranges: [number, number][]) {
  const position = source.getAttribute('position'), normal = source.getAttribute('normal'), index = source.index!;
  const vertices = new Map<number, number>();
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (const [start, count] of ranges) {
    for (let j = start; j < start + count; j++) {
      const v = index.getX(j);
      let dest = vertices.get(v);
      if (dest === undefined) {
        dest = vertices.size;
        vertices.set(v, dest);
        positions.push(position.getX(v), position.getY(v), position.getZ(v));
        normals.push(normal.getX(v), normal.getY(v), normal.getZ(v));
      }
      indices.push(dest);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return geometry;
}

export function FeatureHighlight({ solid, topology, faces, tone = 'selected' }: {
  solid: SolidGeometry; topology: Topology; faces: number[]; tone?: 'selected' | 'shared' | 'hover' | 'cut';
}) {
  const hover = tone === 'hover', shared = tone === 'shared', cut = tone === 'cut';
  const shape = useMemo(() => {
    if (!faces.length || solid.faces.geometry.index?.count !== topology.indices) return null;
    const face = faceGeometry(solid.faces.geometry, faces.map((i) => topology.faceRanges[i]));
    const points: Vec3[] = [];
    const position = solid.edges.getAttribute('position');
    const edges = new Set(faces.flatMap((i) => topology.faceEdges?.[i] ?? []));
    for (const edge of edges) {
      const [start, count] = topology.edgeRanges[edge];
      for (let j = start * 2; j < (start + count) * 2; j++) points.push([position.getX(j), position.getY(j), position.getZ(j)]);
    }
    return { face, points };
  }, [solid, topology, faces]);
  useEffect(() => () => shape?.face.dispose(), [shape]);
  if (!shape) return null;
  return <>
    <mesh geometry={shape.face} raycast={() => {}} renderOrder={hover ? 11 : 12}>
      <meshLambertMaterial color={cut ? '#f9a05a' : hover ? '#7ad9ef' : '#448cff'} emissive={cut ? '#ad4f11' : hover ? '#125567' : '#164dbc'}
        emissiveIntensity={0.55} transparent opacity={shared ? 0.18 : hover ? 0.38 : 0.85} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-3} depthWrite={false} side={DoubleSide} />
    </mesh>
    {shape.points.length > 0 && <>
      <Line segments points={shape.points} color={cut ? '#c15d13' : hover ? '#75dafa' : '#1464eb'} lineWidth={shared ? 1 : hover ? 1.5 : 2.2} depthWrite={false}
        transparent={shared} opacity={shared ? 0.42 : 1}
        polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-4} renderOrder={13} raycast={() => {}} />
      {(cut || tone === 'selected') && <Line segments points={shape.points} color={cut ? '#ed8842' : '#458af7'} lineWidth={1}
        transparent opacity={cut ? .7 : .28} depthWrite={false} depthFunc={GreaterDepth} renderOrder={11} raycast={() => {}} />}
    </>}
  </>;
}
