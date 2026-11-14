import { Html } from '@react-three/drei';
import { useMemo, useState } from 'react';
import { DoubleSide } from 'three';
import { pcbModelAsset } from '@core/pcbModelAssets';
import { buildModule, MATERIALS, MATERIALS_SELECTED } from '@/three/build';
import type { SceneComponent } from './board3d';
import { PcbModels } from './PcbModels';

/** Borrow the catalog cache, but never its robot gestures, physical pose or physics hooks. */
export function BoardComponents({ components, selection, onSelect }: { components: SceneComponent[]; selection: string[]; onSelect?(id: string): void }) {
  const [hovered, setHovered] = useState<string | null>(null);
  return <>{components.map((item) => <group key={item.id} position={item.position} rotation={[0, 0, item.rotation * Math.PI / 180]} userData={{ partId: item.id }} onPointerOver={(event) => { event.stopPropagation(); setHovered(item.id); }} onPointerOut={() => setHovered(null)} onClick={(event) => { if (event.delta > 3) return; event.stopPropagation(); onSelect?.(item.id); }}>
    <group rotation={[0, item.bottom ? Math.PI : 0, 0]}>
      {item.kind === 'models' ? <PcbModels models={item.models} def={item.def} selected={selection.includes(item.id)} fallback={<CatalogBody item={item} selected={selection.includes(item.id)} />} /> : item.kind === 'catalog' ? <CatalogBody item={item} selected={selection.includes(item.id)} /> : <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[item.footprint.width, item.footprint.height]} />
        <meshBasicMaterial color={selection.includes(item.id) ? '#4c8dff' : '#b5bcc6'} opacity={selection.includes(item.id) ? 0.4 : 0.15} transparent depthWrite={false} side={DoubleSide} />
      </mesh>}
    </group>
    {(hovered === item.id || selection.includes(item.id)) && <Html center position={[0, 0, item.bottom ? -4 : 4]} style={{ pointerEvents: 'none', whiteSpace: 'nowrap', background: 'var(--bg-1)', color: 'var(--text)', border: '1px solid var(--line)', padding: '4px 7px', borderRadius: 4, font: '11px var(--font)' }}>
      <strong>{item.id}</strong> · {item.name}{item.kind === 'connection' ? ' · connection footprint' : item.kind === 'models' ? item.models.some((model) => pcbModelAsset(model.assetId).accuracy === 'dimensioned-envelope') ? ' · includes envelope geometry' : ' · sourced model assembly' : ' · unverified catalog body'}
    </Html>}
  </group>)}</>;
}

function CatalogBody({ item, selected }: { item: SceneComponent; selected: boolean }) {
  const built = useMemo(() => buildModule(item.def), [item.def]);
  // The same cached buffers/materials may still be used by the Robot canvas.
  return <group dispose={null}>{built.map((mesh) => <mesh key={mesh.material} castShadow receiveShadow geometry={mesh.geometry} material={(selected ? MATERIALS_SELECTED : MATERIALS)[mesh.material]} />)}</group>;
}
