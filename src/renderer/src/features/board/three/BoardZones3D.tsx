import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Board3DScene } from './board3d';

/** Merged display annotations; native filled polygons are part of the actual copper meshes. */
export function BoardZones3D({ scene, visibleLayers }: { scene: Board3DScene; visibleLayers: PcbCopperLayer[] }) {
  const buffers = useMemo(() => {
    const groups = new Map<string, { layer: PcbCopperLayer; positions: number[] }>();
    for (const region of scene.regionOutlines ?? []) {
      const layer = scene.layers.find((layer) => layer.id === region.layer); if (!layer) continue;
      const key = region.layer + ':' + region.kind, group = groups.get(key) ?? { layer: region.layer, positions: [] };
      const z = layer.z + (layer.z >= 0 ? 1 : -1) * (scene.copperThickness / 2 + .012);
      for (const ring of [region.polygon.outer, ...region.polygon.holes]) ring.forEach((point, i) => { const next = ring[(i + 1) % ring.length]; group.positions.push(point[0], point[1], z, next[0], next[1], z); });
      groups.set(key, group);
    }
    return [...groups].map(([key, group]) => ({ key, layer: group.layer, geometry: new BufferGeometry().setAttribute('position', new Float32BufferAttribute(group.positions, 3)) }));
  }, [scene.regionOutlines, scene.layers, scene.copperThickness]);
  useEffect(() => () => { for (const item of buffers) item.geometry.dispose(); }, [buffers]);
  return <group>{buffers.filter((item) => visibleLayers.includes(item.layer)).map((item) => <lineSegments key={item.key} geometry={item.geometry} renderOrder={3} raycast={() => null} userData={{ regionOutline: item.key }}><lineBasicMaterial color="#d5ad70" transparent opacity={.65} depthWrite={false} depthTest={false} /></lineSegments>)}</group>;
}
