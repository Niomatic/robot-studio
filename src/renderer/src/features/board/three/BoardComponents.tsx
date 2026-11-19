import { Html } from '@react-three/drei';
import { useMemo, useRef, useState } from 'react';
import { DoubleSide, type Group } from 'three';
import { pcbModelAsset } from '@core/pcbModelAssets';
import { buildModule, MATERIALS, MATERIALS_SELECTED } from '@/three/build';
import type { SceneComponent } from './board3d';
import { PcbModels } from './PcbModels';
import type { ComponentCallout as Callout } from './calloutModel';
import { ComponentCallout } from './ComponentCallout';

/** What a component in 3D can be asked for (brief 169): its callout when it is the one selected, its code, its details. */
export interface CalloutProps {
  callout?: Callout | null; rise?: number;
  onOpen?(id: string): void; onCode?(partId: string, path: string): void; onDetails?(partId: string): void;
  /** Its × (brief 172): the callout put away, the component still selected. */
  onCloseCallout?(partId: string): void;
}

/** Borrow the catalog cache, but never its robot gestures, physical pose or physics hooks. */
export function BoardComponents({ components, selection, onSelect, callout, rise = 16, onOpen, onCode, onDetails, onCloseCallout }: { components: SceneComponent[]; selection: string[]; onSelect?(id: string): void } & CalloutProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const body = useRef<Group>(null);
  // A click picks (the second click of a double-click is the double-click's); a double-click opens its details (brief 169).
  return <>{components.map((item) => { const called = callout?.id === item.id; return <group key={item.id} position={item.position} rotation={[0, 0, item.rotation * Math.PI / 180]} userData={{ partId: item.id }} onPointerOver={(event) => { event.stopPropagation(); setHovered(item.id); }} onPointerOut={() => setHovered(null)} onClick={(event) => { if (event.delta > 3 || event.nativeEvent.detail > 1) return; event.stopPropagation(); onSelect?.(item.id); }} onDoubleClick={(event) => { if (event.delta > 3) return; event.stopPropagation(); onOpen?.(item.id); }}>
    <group ref={called ? body : undefined} rotation={[0, item.bottom ? Math.PI : 0, 0]}>
      {item.kind === 'models' ? <PcbModels models={item.models} def={item.def} selected={selection.includes(item.id)} fallback={<CatalogBody item={item} selected={selection.includes(item.id)} />} /> : item.kind === 'catalog' ? <CatalogBody item={item} selected={selection.includes(item.id)} /> : <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[item.footprint.width, item.footprint.height]} />
        <meshBasicMaterial color={selection.includes(item.id) ? '#4c8dff' : '#b5bcc6'} opacity={selection.includes(item.id) ? 0.4 : 0.15} transparent depthWrite={false} side={DoubleSide} />
      </mesh>}
    </group>
    {called && <ComponentCallout callout={callout!} bottom={item.bottom} rise={rise} body={body} onCode={onCode} onDetails={onDetails} onClose={onCloseCallout} />}
    {!called && (hovered === item.id || selection.includes(item.id)) && <Html center position={[0, 0, item.bottom ? -4 : 4]} style={{ pointerEvents: 'none', whiteSpace: 'nowrap', background: 'var(--bg-1)', color: 'var(--text)', border: '1px solid var(--line)', padding: '4px 7px', borderRadius: 4, font: '11px var(--font)' }}>
      <strong>{item.id}</strong> · {item.name}{item.kind === 'connection' ? ' · connection footprint' : item.kind === 'models' ? item.models.some((model) => pcbModelAsset(model.assetId).accuracy === 'dimensioned-envelope') ? ' · includes envelope geometry' : ' · sourced model assembly' : ' · unverified catalog body'}
    </Html>}
  </group>; })}</>;
}

function CatalogBody({ item, selected }: { item: SceneComponent; selected: boolean }) {
  const built = useMemo(() => buildModule(item.def), [item.def]);
  // The same cached buffers/materials may still be used by the Robot canvas.
  return <group dispose={null}>{built.map((mesh) => <mesh key={mesh.material} castShadow receiveShadow geometry={mesh.geometry} material={(selected ? MATERIALS_SELECTED : MATERIALS)[mesh.material]} />)}</group>;
}
