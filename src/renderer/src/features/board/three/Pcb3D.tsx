import { OrbitControls } from '@react-three/drei';
import type { PcbGraphicLayer } from '@core/pcbGraphics';
import { useZoomSpeed, VIEW_MOUSE } from '@/three/viewMouse';
import { Canvas, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { ACESFilmicToneMapping, Color, PCFSoftShadowMap } from 'three';
import { boardLayout, partsForBoard } from '@core/boards';
import { pcbModelAsset } from '@core/pcbModelAssets';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { ModuleLookup, Project } from '@core/types';
import { pcbUnits, formatPcbLength } from '@core/pcbUnits';
import { useApp } from '@/state/store';
import { PCB_STUDIO, STUDIO } from '@/three/theme';
import { RealisticStudio, ViewRender, type Occlusion } from '@/three/Studio';
import { BoardCamera, type Pcb3DView } from './BoardCamera';
import { BoardContents } from './BoardContents';
import { BoardStudio } from './BoardStudio';
import { boardSceneBounds, projectBoardScene } from './board3d';
import type { CalloutProps } from './BoardComponents';
import { componentCallout } from './calloutModel';
import { boardStudio } from './studioRig';

export type { Pcb3DView } from './BoardCamera';
export interface Pcb3DProps extends Omit<CalloutProps, 'callout' | 'rise'> {
  project: Project; boardId: string; lookup: ModuleLookup;
  selection?: string[]; onSelect?(id: string): void;
  /** A click that lands on no component (brief 171): the selection, and its callout, are let go. */
  onMissed?(): void;
  /** No callout (brief 172): while the Details panel is open, or after its × or Details put it away. */
  hideCallout?: boolean;
  view?: Pcb3DView; viewRevision?: number; xray?: boolean;
  showBodies?: boolean; showCopper?: boolean; showHoles?: boolean; showReferences?: boolean; visibleLayers?: PcbCopperLayer[];
  /** The silkscreen and mask layers not shown (brief 155). */
  hiddenGraphicLayers?: PcbGraphicLayer[];
  /** The realistic display (brief 160): the studio of the robot's realistic view, glossy mask, no review artwork. */
  realistic?: boolean;
}

/** A board's gaps are millimetres: a chip on its pads, a header on the board, a module on its pins. */
const BOARD_AO: Occlusion = { radius: 3, thickness: .6, scale: 1.15, denoise: 3 };

/** Demand rendering must explicitly repaint a changed scene background. */
function BoardBackground({ color }: { color: string }) {
  const { scene, invalidate } = useThree();
  useLayoutEffect(() => { scene.background = new Color(color); invalidate(); }, [scene, invalidate, color]);
  return null;
}

/** Mount only in 3D mode: idle boards render on demand and never run robot simulation. */
export function Pcb3D({ project, boardId, lookup, selection = [], onSelect, view = 'isometric', viewRevision = 0, xray = false, showBodies = true, showCopper = true, showHoles = true, showReferences = true, visibleLayers, hiddenGraphicLayers, realistic = false, onMissed, hideCallout = false, onOpen, onCode, onDetails, onCloseCallout }: Pcb3DProps) {
  const theme = useApp((state) => state.theme);
  const zoomSpeed = useZoomSpeed();
  const pcb = boardLayout(project, boardId), units = pcbUnits(pcb), { units: _units, ...physical } = pcb;
  const inputKey = JSON.stringify({ id: project.id, boardId, pcb: physical, parts: partsForBoard(project, boardId).map((part) => ({ id: part.id, name: part.name, module: lookup(part.moduleId) })) });
  const scene = useMemo(() => projectBoardScene(project, lookup, boardId), [inputKey]);
  const layers = visibleLayers ?? scene.layers.map((layer) => layer.id);
  // One component selected is called out (brief 169); several, or none, are not.
  const callout = selection.length === 1 && !hideCallout ? componentCallout(project, lookup, boardId, selection[0]) : null;
  const bounds = useMemo(() => boardSceneBounds(scene), [scene]), floor = useMemo(() => boardStudio(bounds).floor, [bounds]);
  const catalog = scene.components.filter((item) => item.kind === 'catalog').length, proxies = scene.components.filter((item) => item.kind === 'connection').length, modeled = scene.components.filter((item) => item.kind === 'models').length;
  const limited = new Set(scene.components.flatMap((item) => item.models.filter((model) => pcbModelAsset(model.assetId).accuracy !== 'vendor').map((model) => model.assetId))).size;
  return <div style={{ width: '100%', height: '100%', position: 'relative' }} data-pcb-3d={boardId}>
    <Canvas aria-label="Interactive 3D PCB review" frameloop="demand" shadows={{ type: PCFSoftShadowMap }} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 }} dpr={[1, 1.75]} camera={{ position: [160, -200, 170], up: [0, 0, 1], fov: 38, near: 0.01, far: 10000 }} onPointerMissed={(event) => { if (event.button === 0 && event.target instanceof HTMLCanvasElement) onMissed?.(); }}>
      <BoardBackground color={realistic ? STUDIO[theme].background : PCB_STUDIO[theme].background} />
      {realistic ? <RealisticStudio theme={theme} bounds={bounds} floor={floor} /> : <BoardStudio board={scene} theme={theme} />}
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} minDistance={2} maxDistance={100000} zoomSpeed={zoomSpeed} mouseButtons={VIEW_MOUSE} />
      <BoardCamera scene={scene} cameraKey={`${project.id}:${boardId}`} view={view} viewRevision={viewRevision} />
      <BoardContents scene={scene} selection={selection} onSelect={onSelect} showBodies={showBodies} showCopper={showCopper} showHoles={showHoles} showReferences={showReferences} visibleLayers={layers} xray={xray} hiddenGraphicLayers={hiddenGraphicLayers} realistic={realistic} callout={callout} onOpen={onOpen} onCode={onCode} onDetails={onDetails} onCloseCallout={onCloseCallout} />
      {realistic && <ViewRender realistic ao={BOARD_AO} />}
    </Canvas>
    <details style={{ position: 'absolute', bottom: 12, left: 14, right: 14, width: 'fit-content', maxWidth: 'calc(100% - 28px)', font: '11px var(--font)', color: 'var(--text-3)', background: 'var(--bg-1)', borderRadius: 5, padding: '4px 7px' }}>
      <summary style={{ cursor: 'pointer' }}>
      {scene.layers.length} copper layers · {formatPcbLength(scene.thickness, units)} · {modeled} sourced model assemblies{catalog ? ` · ${catalog} unverified catalog bodies` : ''}{proxies ? ` · ${proxies} connection footprints` : ''}{scene.missingModules.length ? ` · ${scene.missingModules.length} missing modules` : ''}{scene.holes.some((hole) => !hole.cutout) ? ' · Invalid bores: review design rules' : ''}
      {limited ? ` · ${limited} assets have limited detail or nominal dimensions` : ''} · Model notes
      </summary>
      <ul style={{ maxHeight: 180, overflow: 'auto', paddingLeft: 18, margin: '8px 0 2px', color: 'var(--text-2)', lineHeight: 1.5 }}><li>Identification labels and corner marks are review artwork. The silkscreen and mask openings drawn on the board are the board's own; their text is shown in a system font, KiCad plots its stroke font.</li>{scene.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
    </details>
  </div>;
}
