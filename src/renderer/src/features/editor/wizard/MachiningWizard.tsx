import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseThread } from '@core/drawing/thread';
import { holePresetSizes } from '@core/holeStandards';
import { v3 } from '@core/math';
import type { Feature } from '@core/solid';
import type { ModuleDef, Vec3 } from '@core/types';
import type { PickSurface } from '@/features/parts/PartPreview';
import { faceOfTriangle } from '@/three/topology';
import { CadToolIcon } from '../CadToolIcon';
import { ModelViewport } from '../ModelViewport';
import { useDimensionSnap } from '../preview/DimensionSnapControl';
import { dimensionStep } from '../preview/dimensionSnap';
import { snapSurfacePoint } from '../preview/snapSurfacePoint';
import { FeatureHighlight } from '../selection/FeatureHighlight';
import { CosmeticThread } from './CosmeticThread';
import { drillPosition } from './drillPosition';
import { HoleWizardPanel } from './HoleWizardPanel';
import { MachiningDimensions } from './MachiningDimensions';
import { shaftPosition } from './shaftPosition';
import type { WizardFeature, WizardPosition } from './types';
import { useMachiningPreview } from './useMachiningPreview';
import { wizardPositions, type WizardStart } from './wizardDraft';
import { WizardMarkers } from './WizardMarkers';
import { HoleToolGhost } from './HoleToolGhost';
import { resetWizardHistory, updateWizard, useWizardHistory } from './wizardHistory';

export function MachiningWizard({ start, module, features, path, locked, onApply, onCancel }: {
  start: WizardStart; module: ModuleDef; features: Feature[]; path: number[]; locked: boolean;
  onApply(value: WizardFeature): void; onCancel(): void;
}) {
  const initial = useMemo(() => ({ value: start.initial, positions: start.editing === null ? [] : wizardPositions(start.initial) }), [start]);
  useLayoutEffect(() => { resetWizardHistory(initial); return () => resetWizardHistory(null); }, [initial]);
  const { value, positions } = useWizardHistory((s) => s.current) ?? initial;
  const [selected, setActive] = useState(0);
  const active = Math.max(0, Math.min(selected, positions.length - 1));
  const [pick, setPick] = useState<'add' | 'replace' | null>(start.editing === null ? 'replace' : null);
  const [pickError, setPickError] = useState('');
  const [hover, setHover] = useState<WizardPosition | null>(null);
  const [resultView, setResultView] = useState(false);
  const snap = useDimensionSnap();
  const drag = useRef<'idle' | 'start' | 'moving'>('idle');
  const external = value.op === 'externalThread';
  const preview = useMachiningPreview(module, features, path, start.editing, value, positions, !!pick);
  const { stockTopology, stepMesh, topology, faces, removed } = preview;
  const missed = value.op === 'hole' && !!stepMesh && !faces.length && removed !== null && removed <= 0;
  const error = pickError || preview.error || (missed ? 'The hole removes no material at this position.' : null);
  const canApply = !locked && !pick && preview.verified && !error;
  const showStock = !!pick || !(resultView ? preview.resultMesh : stepMesh);
  const displayed = showStock ? preview.stock : resultView ? preview.result : preview.step;
  const ghost = pick ? hover : showStock && !resultView ? positions[active] : null;
  const diameter = external ? Number(value.thread.match(/^M([\d.]+)/i)?.[1]) : value.profile && value.profile.type !== 'tapped' ? value.profile.diameter : value.diameter;

  function stopPicking() { setPick(null); setHover(null); setPickError(''); }
  const escape = useEffectEvent(() => { if (pick) stopPicking(); else onCancel(); });
  useEffect(() => {
    const cancel = () => escape();
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);

  function target(point: Vec3, normal: Vec3, triangle: number, mmPerPixel: number): (WizardPosition & { diameter?: number; available?: number }) | null {
    if (!stockTopology) return null;
    if (external) return shaftPosition(stockTopology, triangle, point);
    const location = snapSurfacePoint(point, triangle, stockTopology, preview.stockMesh, dimensionStep(snap, mmPerPixel));
    return drillPosition(stockTopology.faces[faceOfTriangle(stockTopology, triangle)], location, normal);
  }
  const place: PickSurface = (point, normal, triangle, mmPerPixel) => {
    if (!pick || locked) return;
    const next = target(point, normal, triangle, mmPerPixel);
    if (!next) { setPickError('Select the outside of a cylindrical shaft or its circular end.'); return; }
    let placedValue = value;
    if (external && next.diameter !== undefined && next.available !== undefined) {
      const diameter = next.diameter;
      const thread = holePresetSizes('tapped').find((s) => s === value.thread && Math.abs(parseThread(s).nominal - diameter) < .005)
        ?? holePresetSizes('clearance').find((s) => Math.abs(parseThread(s).nominal - diameter) < .005);
      if (!thread) { setPickError(`Shaft Ø${diameter} mm has no matching standard die in this library.`); return; }
      placedValue = { ...value, thread, length: Math.min(value.length, next.available) };
    }
    const position = { at: next.at, axis: next.axis };
    const append = pick === 'add' || !positions.length;
    if (positions.some((p, i) => (append || i !== active) && v3(p.at).distanceTo(v3(position.at)) < .001 && Math.abs(v3(p.axis).normalize().dot(v3(position.axis))) > .99999)) {
      setPickError('There is already a hole at this position.'); return;
    }
    updateWizard({ value: placedValue, positions: append ? [...positions, position] : positions.map((p, i) => i === active ? position : p) });
    if (append) setActive(positions.length);
    setResultView(false);
    stopPicking();
  };
  return <>
    <ModelViewport module={module} preview={displayed} name={module.name} locked={locked} featurePreview frameBounds={preview.stock.measured?.bounds}
      picking={!!pick} onPickSurface={pick && preview.stockMesh && !locked ? place : undefined}
      onHoverSurface={pick && preview.stockMesh && !locked ? (p, n, tri, scale) => setHover(target(p, n, tri, scale)) : undefined}
      onLeaveSurface={pick ? () => setHover(null) : undefined} cancelPickLabel="Cancel placement"
      pickHint={external ? 'Pick the shaft near the end to thread' : 'Click a face at the hole centre'} onCancelPick={stopPicking}>
      {pick && <WizardMarkers positions={positions} active={active} hover={hover} diameter={diameter} />}
      {value.op === 'hole' && !error && ghost && <HoleToolGhost hole={value} position={ghost} />}
      {!showStock && !resultView && stepMesh && topology && <FeatureHighlight solid={stepMesh} topology={topology} faces={faces} tone="cut" />}
      {!pick && !resultView && positions[active] && !locked &&
        <MachiningDimensions value={value} position={positions[active]} topology={topology} faces={faces}
          onDrag={(moving) => { drag.current = moving ? 'start' : 'idle'; }}
          onChange={(next) => { updateWizard({ value: next }, drag.current === 'moving'); if (drag.current !== 'idle') drag.current = 'moving'; }} />}
      {!showStock && !resultView && preview.feature?.op === 'externalThread' && <CosmeticThread feature={preview.feature} />}
    </ModelViewport>
    <aside className="cad-inspector" aria-label={external ? 'External thread wizard' : 'Hole wizard'}>
      <header><CadToolIcon name={external ? 'externalThread' : 'hole-wizard'} size={22} /><h2>{external ? 'External thread' : 'Hole Wizard'}</h2></header>
      <HoleWizardPanel value={value} onChange={(v) => { updateWizard({ value: v }); setPickError(''); }}
        positions={positions} activePosition={active} onPositionsChange={(p) => { updateWizard({ positions: p }); setPickError(''); }}
        onSelectPosition={setActive} onPick={(mode) => { setPick(mode); setResultView(false); setPickError(''); }} onCancelPick={stopPicking} picking={!!pick}
        resultView={resultView} onResultView={setResultView} busy={locked} error={error}
        validating={!!positions.length && !pick && !locked && !preview.verified && !error}
        canApply={canApply} onApply={() => { if (canApply && preview.feature) onApply(preview.feature); }} onCancel={onCancel} />
    </aside>
  </>;
}
