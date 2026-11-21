import { Box, Check, Eye, MousePointer2, FlipVertical2, PencilRuler, X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { Feature } from '@core/solid';
import type { Bounds, ModuleDef, Vec3 } from '@core/types';
import { round } from '@core/math';

import { faceOfTriangle } from '@/three/topology';
import { useFeaturePreview } from './useFeaturePreview';
import { CadToolIcon } from '../CadToolIcon';
import { FeatureEditor } from '../FeatureEditor';
import { ModelViewport } from '../ModelViewport';
import { previewEdits } from '../draftHistory';
import { featureName } from '../featureCatalog';
import { adjustAtPlacement, canPlace, placeOnFace, type Placement, type PrimitiveTool } from './featurePlacement';
import { PlacementGhost } from './PlacementGhost';
import { MovingStock, PlacementPlane, ToolVolume } from './ToolVolume';
import { FeatureGrips } from './FeatureGrips';
import { useDimensionSnap } from './DimensionSnapControl';
import { dimensionStep, snapDimension } from './dimensionSnap';
import { snapSurfacePoint } from './snapSurfacePoint';
import { ModelSketchGrips } from '../sketch/ModelSketchGrips';
import { hasProfile } from '../profileFeature';
import './featurePreview.css';

export type PreviewStart = { initial: Feature; proposed?: Feature; placement?: Placement; index: number | null; sourceKey: string; editProfile?: boolean };


export function FeaturePreview({ start, module, features, path, laser, locked, onApply, onCancel }: {
  start: PreviewStart; module: ModuleDef; features: Feature[]; path: number[]; laser: boolean; locked: boolean;
  onApply(f: Feature): void; onCancel(): void;
}) {
  useLayoutEffect(() => {
    previewEdits.reset(start.initial);
    if (start.proposed) previewEdits.set(start.proposed);
    return () => previewEdits.reset(null);
  }, [start]);
  const value = previewEdits.useHistory((s) => s.current) ?? start.initial;
  const [resultView, setResultView] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [editProfile, setEditProfile] = useState(start.editProfile ?? false);
  const snap = useDimensionSnap();
  const [hoverShape, setHoverShape] = useState<PrimitiveTool | null>(null);
  const [pickError, setPickError] = useState('');
  const anchor = useRef(start.placement);
  const drag = useRef<'idle' | 'start' | 'moving'>('idle');
  const { stock, result, topology, hasStock, stockMesh, hasVolume, drawn, toolBounds, scale, shift, frame, showResult, cut,
    delta, error, missedCut, valid: verified } = useFeaturePreview(module, features, path, start.index, value, resultView, placing);
  const valid = verified && !locked;
  const lastFrame = useRef(frame);
  const [dragFrame, setDragFrame] = useState<Bounds>();
  useLayoutEffect(() => { if (frame) lastFrame.current = frame; }, [frame]);
  function beginDrag(active: boolean) {
    drag.current = active ? 'start' : 'idle';
    setDragFrame(active ? frame ?? lastFrame.current : undefined);
  }
  function changeOnModel(next: Feature) {
    if (drag.current === 'moving') previewEdits.useHistory.setState({ current: next });
    else { previewEdits.set(next); drag.current = 'moving'; }
  }
  const name = featureName(value).split(' · ')[0];
  const verb = cut && value.op === 'extrude' ? 'cut' : name.toLowerCase();
  function togglePlacement(active: boolean) { setPlacing(active); setHoverShape(null); setPickError(''); }
  const escape = useEffectEvent(() => { if (placing) togglePlacement(false); else onCancel(); });
  useEffect(() => {
    const cancel = () => escape();
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);
  function location(point: Vec3, triangle: number | undefined, mmPerPixel: number): Vec3 {
    const step = dimensionStep(snap, mmPerPixel);
    return triangle === undefined ? [snapDimension(point[0], step), snapDimension(point[1], step), 0]
      : snapSurfacePoint(point, triangle, topology, stockMesh, step);
  }
  function place(point: Vec3, normal: Vec3, triangle: number | undefined, mmPerPixel: number) {
    if (locked) return;
    if (value.op === 'extrude') {

      const face = topology && triangle !== undefined ? topology.faces[faceOfTriangle(topology, triangle)] : undefined;
      const axis = value.plane === 'XZ' ? 1 : value.plane === 'YZ' ? 0 : 2;
      if (face?.kind !== 'plane' || Math.abs(face.axis[axis]) < .999999) {
        setPickError(`Choose a flat face parallel to the ${value.plane ?? 'XY'} sketch plane.`);
        return;
      }
      previewEdits.set({ ...value, offset: round(face.center[axis], 5) });
    }
    if (canPlace(value)) {
      point = location(point, triangle, mmPerPixel);
      anchor.current = { point, normal };
      previewEdits.set(placeOnFace(value, point, normal));
    }
    togglePlacement(false);
    setResultView(false);
  }
  function hoverPosition(point: Vec3, normal: Vec3, triangle: number | undefined, mmPerPixel: number) {
    if (canPlace(value)) setHoverShape(placeOnFace(value, location(point, triangle, mmPerPixel), normal));
  }
  function feedback() {
    if (error || pickError) return error || pickError;
    if (placing) return 'Choose the placement on the model.';
    if (missedCut) return 'The cut misses the stock. Check its position and direction.';
    if (!valid || !result.measured) return 'Checking preview…';
    if (hasVolume && delta !== null && Math.abs(delta) < .001) return 'This shape adds no material at its current position.';
    if (delta !== null && Math.abs(delta) >= .001) return `${delta > 0 ? '+' : '−'}${Number(Math.abs(delta).toFixed(2)).toLocaleString()} mm³`;
    return `${Number(result.measured.volume_mm3.toFixed(2)).toLocaleString()} mm³`;
  }
  return <>
    <ModelViewport module={module} preview={showResult && result.measured ? result : stock} name={module.name} locked={locked} featurePreview
      showSnap={editProfile || value.op !== 'revolve' && value.op !== 'rotate'} frameBounds={dragFrame ?? frame ?? lastFrame.current}
      picking={placing} onPickSurface={placing && hasStock && stockMesh ? place : undefined}
      onHoverSurface={placing && hasStock ? hoverPosition : undefined} onLeaveSurface={placing ? () => setHoverShape(null) : undefined}
      pickHint={value.op === 'extrude' ? `Pick a start face parallel to ${value.plane ?? 'XY'}` : hasStock ? 'Click a face to place the shape' : 'Click a position on the XY plane'} onCancelPick={() => togglePlacement(false)} cancelPickLabel="Cancel placement">
      {placing && !hasStock && <PlacementPlane onPlace={place} onHover={hoverPosition} />}
      {placing && hoverShape && <PlacementGhost shape={hoverShape}/>}
      {!placing && !showResult && drawn && <group scale={scale} position={shift}><ToolVolume solid={drawn} cut={cut} /></group>}
      {!placing && !showResult && !drawn && canPlace(value) && <PlacementGhost shape={value} />}
      {!result.measured && !error && stockMesh && (value.op === 'translate' || value.op === 'rotate') && <MovingStock feature={value} solid={stockMesh} />}
      {!placing && !locked && (editProfile && hasProfile(value)
        ? <ModelSketchGrips feature={value} snap={snap} onDrag={beginDrag} onChange={(sketch) => changeOnModel({ ...value, sketch })} />
        : !laser && <FeatureGrips feature={value} bounds={toolBounds} stockBounds={stock.measured?.bounds} faces={topology?.faces} snap={snap} allowFaceDrag={!showResult} onChange={changeOnModel} onDrag={beginDrag} />)}
    </ModelViewport>
    <aside className="cad-inspector cad-preview-inspector" aria-label="Feature preview settings">
      <header><CadToolIcon name={cut && value.op === 'extrude' ? 'cut' : value.op} size={23} /><h2>{start.index === null ? 'New' : 'Edit'} {verb}</h2></header>
      <fieldset className="cad-inspector-scroll" disabled={locked}>
        {hasVolume && <div className="cad-preview-views" role="group" aria-label="Preview display">
          <button type="button" aria-pressed={!resultView} onClick={() => { setResultView(false); togglePlacement(false); }}><i data-cut={cut || undefined} />Tool volume</button>
          <button type="button" aria-pressed={resultView} onClick={() => { setResultView(true); togglePlacement(false); }}><Eye size={14}/>Result</button>
        </div>}
        {canPlace(value) && <button className="btn sm cad-position-tool" type="button" aria-pressed={placing} disabled={hasStock && !stockMesh}
          onClick={() => togglePlacement(!placing)}><MousePointer2 size={15}/>{hasStock ? 'Place on face' : 'Place on XY plane'}</button>}
        {hasProfile(value) && <button type="button" className="btn sm cad-position-tool" aria-pressed={editProfile}
          onClick={() => { setEditProfile(!editProfile); setResultView(false); togglePlacement(false); }}>
          {editProfile ? <Box size={15}/> : <PencilRuler size={15}/>}{editProfile ? 'Finish profile edit' : 'Edit profile on model'}</button>}
        <FeatureEditor feature={value} first={!hasStock} laser={laser} onChange={(next) => previewEdits.set(adjustAtPlacement(value, next, anchor.current))} />
        {value.op === 'extrude' && !laser && <div className="cad-extrude-start">
          {hasStock && <button className="btn sm" type="button" aria-pressed={placing} disabled={!stockMesh} onClick={() => togglePlacement(!placing)}><MousePointer2 size={14}/>Start on face</button>}
          {!!value.offset && <button className="btn sm" type="button" onClick={() => { togglePlacement(false); previewEdits.set({ ...value, offset: 0 }); }}>Use sketch plane</button>}
          <button className="btn sm" type="button" onClick={() => previewEdits.set({ ...value, height: -value.height })}><FlipVertical2 size={15}/>Reverse direction</button>
        </div>}
      </fieldset>
      <div className="cad-preview-feedback" role="status" data-error={!!(error || pickError) || missedCut || undefined}>
        {feedback()}
      </div>
      <footer className="cad-finish-actions"><button type="button" className="btn sm" onClick={onCancel}><X size={14}/>Cancel</button>
        <button type="button" className="btn sm primary" disabled={!valid} onClick={() => { if (valid) onApply(value); }}><Check size={15}/>Accept {verb}</button></footer>
    </aside>
  </>;
}
