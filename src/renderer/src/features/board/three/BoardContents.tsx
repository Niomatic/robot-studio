import { useEffect, useMemo } from 'react';
import { DoubleSide } from 'three';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Board3DScene } from './board3d';
import { buildBoardGeometry } from './boardGeometry';
import { BoardComponents } from './BoardComponents';
import { boardSurfaceMaterials } from './boardSurfaceMaterials';
import { BoardSurfaceOverlay } from './BoardSurfaceOverlay';
import { BoardZones3D } from './BoardZones3D';
import { BoardArtwork3D } from './BoardArtwork3D';
import type { PcbGraphicLayer } from '@core/pcbGraphics';

const NONE: PcbGraphicLayer[] = [];

/** Flat routed copper and actual bores share the selected board's layer dimensions. */
export function BoardContents({ scene, selection, onSelect, showBodies, showCopper, showHoles, showReferences = true, visibleLayers, xray, hiddenGraphicLayers = NONE }: { scene: Board3DScene; selection: string[]; onSelect?(id: string): void; showBodies: boolean; showCopper: boolean; showHoles: boolean; showReferences?: boolean; visibleLayers: PcbCopperLayer[]; xray: boolean; hiddenGraphicLayers?: PcbGraphicLayer[] }) {
  const geometryKey = JSON.stringify({ width: scene.width, height: scene.height, thickness: scene.thickness, copperThickness: scene.copperThickness, layers: scene.layers, dielectric: scene.dielectric, pads: scene.pads, vias: scene.vias, holes: scene.holes, traces: scene.traces, zones: scene.zones });
  const geometry = useMemo(() => buildBoardGeometry(scene, showHoles), [geometryKey, showHoles]);
  const materials = boardSurfaceMaterials(scene.masks.top, xray), under = boardSurfaceMaterials(scene.masks.bottom, xray);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <group>
    {geometry.dielectric.map((slab, index) => <mesh geometry={slab} key={index} castShadow={!xray} receiveShadow={!xray}>
      <meshStandardMaterial attach="material-0" {...materials.mask} side={DoubleSide} />
      <meshStandardMaterial attach="material-1" {...materials.edge} side={DoubleSide} />
      <meshStandardMaterial attach="material-2" {...under.mask} side={DoubleSide} />
    </mesh>)}
    {showCopper && [...geometry.copper].filter(([layer]) => visibleLayers.includes(layer)).map(([layer, copper]) => <mesh key={layer} geometry={copper} userData={{ copperLayer: layer }} castShadow receiveShadow>
      <meshStandardMaterial attach="material-0" {...materials.pad} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} side={DoubleSide} />
      <meshStandardMaterial attach="material-1" {...(layer === 'top' ? materials.track : layer === 'bottom' ? under.track : materials.pad)} side={DoubleSide} />
    </mesh>)}
    {showCopper && geometry.barrels && <mesh geometry={geometry.barrels} castShadow receiveShadow><meshStandardMaterial {...materials.pad} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} side={DoubleSide} /></mesh>}
    <BoardZones3D scene={scene} visibleLayers={visibleLayers} />
    {!xray && <><BoardArtwork3D scene={scene} side="top" hidden={hiddenGraphicLayers} /><BoardArtwork3D scene={scene} side="bottom" hidden={hiddenGraphicLayers} /></>}
    {showReferences && !xray && <><BoardSurfaceOverlay scene={scene} side="top" showHoles={showHoles} /><BoardSurfaceOverlay scene={scene} side="bottom" showHoles={showHoles} /></>}
    {showBodies && <BoardComponents components={scene.components} selection={selection} onSelect={onSelect} />}
  </group>;
}
