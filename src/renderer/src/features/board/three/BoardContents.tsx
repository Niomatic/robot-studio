import { useEffect, useMemo } from 'react';
import { DoubleSide } from 'three';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Board3DScene } from './board3d';
import { buildBoardGeometry } from './boardGeometry';
import { BoardComponents, type CalloutProps } from './BoardComponents';
import { boardSurfaceMaterials } from './boardSurfaceMaterials';
import { BoardSurfaceOverlay } from './BoardSurfaceOverlay';
import { BoardZones3D } from './BoardZones3D';
import { BoardArtwork3D } from './BoardArtwork3D';
import type { PcbGraphicLayer } from '@core/pcbGraphics';

const NONE: PcbGraphicLayer[] = [];

/** Flat routed copper and actual bores share the selected board's layer dimensions. */
/**
 * Realistic (brief 160) gives the mask its lacquer — a clear coat over the colour, as a board's mask shines — and leaves
 * out what is the review's, not the board's: identification labels, corner marks and region outlines.
 */
export function BoardContents({ scene, selection, onSelect, showBodies, showCopper, showHoles, showReferences = true, visibleLayers, xray, hiddenGraphicLayers = NONE, realistic = false, callout, onOpen, onCode, onDetails, onCloseCallout }: CalloutProps & { scene: Board3DScene; selection: string[]; onSelect?(id: string): void; showBodies: boolean; showCopper: boolean; showHoles: boolean; showReferences?: boolean; visibleLayers: PcbCopperLayer[]; xray: boolean; hiddenGraphicLayers?: PcbGraphicLayer[]; realistic?: boolean }) {
  const geometryKey = JSON.stringify({ width: scene.width, height: scene.height, thickness: scene.thickness, copperThickness: scene.copperThickness, layers: scene.layers, dielectric: scene.dielectric, pads: scene.pads, vias: scene.vias, holes: scene.holes, traces: scene.traces, zones: scene.zones });
  const geometry = useMemo(() => buildBoardGeometry(scene, showHoles), [geometryKey, showHoles]);
  const materials = boardSurfaceMaterials(scene.masks.top, xray, realistic), under = boardSurfaceMaterials(scene.masks.bottom, xray, realistic);
  const lacquer = realistic && !xray ? { clearcoat: .25, clearcoatRoughness: .55 } : {};
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <group>
    {geometry.dielectric.map((slab, index) => <mesh geometry={slab} key={index} castShadow={!xray} receiveShadow={!xray}>
      <meshPhysicalMaterial attach="material-0" {...materials.mask} {...(scene.masks.top ? lacquer : {})} side={DoubleSide} />
      <meshStandardMaterial attach="material-1" {...materials.edge} side={DoubleSide} />
      <meshPhysicalMaterial attach="material-2" {...under.mask} {...(scene.masks.bottom ? lacquer : {})} side={DoubleSide} />
    </mesh>)}
    {showCopper && [...geometry.copper].filter(([layer]) => visibleLayers.includes(layer)).map(([layer, copper]) => <mesh key={layer} geometry={copper} userData={{ copperLayer: layer }} castShadow receiveShadow>
      <meshStandardMaterial attach="material-0" {...materials.pad} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} side={DoubleSide} />
      <meshStandardMaterial attach="material-1" {...(layer === 'top' ? materials.track : layer === 'bottom' ? under.track : materials.pad)} side={DoubleSide} />
    </mesh>)}
    {showCopper && geometry.barrels && <mesh geometry={geometry.barrels} castShadow receiveShadow><meshStandardMaterial {...materials.pad} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} side={DoubleSide} /></mesh>}
    {!realistic && <BoardZones3D scene={scene} visibleLayers={visibleLayers} />}
    {!xray && <><BoardArtwork3D scene={scene} side="top" hidden={hiddenGraphicLayers} /><BoardArtwork3D scene={scene} side="bottom" hidden={hiddenGraphicLayers} /></>}
    {showReferences && !xray && !realistic && <><BoardSurfaceOverlay scene={scene} side="top" showHoles={showHoles} /><BoardSurfaceOverlay scene={scene} side="bottom" showHoles={showHoles} /></>}
    {showBodies && <BoardComponents components={scene.components} selection={selection} onSelect={onSelect} callout={callout} rise={Math.max(14, Math.max(scene.width, scene.height) * .11)} onOpen={onOpen} onCode={onCode} onDetails={onDetails} onCloseCallout={onCloseCallout} />}
  </group>;
}
