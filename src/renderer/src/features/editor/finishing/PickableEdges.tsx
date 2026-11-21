import { Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { Mesh } from 'three';
import type { Topology } from '@core/solid';
import type { ModuleDef, Vec3 } from '@core/types';
import { useSolid } from '@/three/solidMesh';
import { edgeRaycast } from '../selection/edgeRaycast';

/** Raycast the display lines with a screen-sized target and reject edges hidden by the stock. */
export function PickableEdges({ stock, topology, active, onHover, onPick }: {
  stock: ModuleDef; topology: Topology; active: number | null; onHover(i: number | null): void; onPick(i: number): void;
}) {
  const solid = useSolid(stock);
  const height = useThree((s) => s.size.height);
  const occluder = useMemo(() => solid && new Mesh(solid.faces.geometry), [solid]);
  const points = useMemo(() => {
    if (!solid || active === null) return [];
    const [start, count] = topology.edgeRanges[active];
    const coords = solid.edges.getAttribute('position');
    return Array.from({ length: count * 2 }, (_, j): Vec3 => {
      const i = start * 2 + j;
      return [coords.getX(i), coords.getY(i), coords.getZ(i)];
    });
  }, [solid, topology, active]);
  if (!solid || !occluder) return null;

  function edgeAt(vertex: number | undefined) {
    if (vertex === undefined) return -1;
    const segment = Math.floor(vertex / 2);
    const index = topology.edgeRanges.findIndex(([start, count]) => segment >= start && segment < start + count);
    return topology.edges[index]?.pickPoint ? index : -1;
  }
  return <>
    <lineSegments geometry={solid.edges} raycast={edgeRaycast(occluder, height, 7)} onPointerMove={(e) => {
      if (!e.buttons) { const i = edgeAt(e.index); onHover(i < 0 ? null : i); }
    }} onPointerOut={() => onHover(null)} onClick={(e) => {
      const i = edgeAt(e.index);
      if (e.delta <= 4 && i >= 0) { e.stopPropagation(); onPick(i); }
    }}>
      <lineBasicMaterial colorWrite={false} depthWrite={false} />
    </lineSegments>
    {points.length > 0 && <Line segments points={points} color="#148fe3" lineWidth={4} depthTest={false} raycast={() => {}} renderOrder={12} />}
  </>;
}
