import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, MousePointer2, X } from 'lucide-react';
import type { Feature } from '@core/solid';
import type { ModuleDef } from '@core/types';
import { useKernelPreview } from '@/features/parts/PartPreview';
import { CadToolIcon } from '../CadToolIcon';
import { Dimension } from '../FeatureInputs';
import { ModelViewport } from '../ModelViewport';
import { applyFeatureAt, editFeatureList, featureListAt, withFeatures } from '../featureDraft';
import { usePickGeometry } from '../wizard/usePickGeometry';
import { PickableEdges } from './PickableEdges';
import { finishEdits } from '../draftHistory';
import { DimensionGrip } from '../preview/DimensionGrip';
import { useDimensionSnap } from '../preview/DimensionSnapControl';
import { finishDimension } from './finishDimension';

type Finish = Extract<Feature, { op: 'fillet' | 'chamfer' }>;
export type FinishStart = { feature: Finish; index: number | null; sourceKey: string };

export function EdgeFinishPicker({ start, module, features, path, locked, onApply, onCancel }: {
  start: FinishStart; module: ModuleDef; features: Feature[]; path: number[]; locked: boolean;
  onApply(value: Finish): void; onCancel(): void;
}) {
  const initial = useMemo(() => ({ op: start.feature.op, size: start.feature.op === 'fillet' ? start.feature.radius : start.feature.distance,
    selected: start.index === null ? null : start.feature.edges ? 'existing' as const : 'all' as const }), [start]);
  useLayoutEffect(() => { finishEdits.reset(initial); return () => finishEdits.reset(null); }, [initial]);
  const values = finishEdits.useHistory((s) => s.current) ?? initial;
  const { size, selected } = values;
  const [repicking, setPicking] = useState(false);
  const picking = selected === null || repicking;
  const [hover, setHover] = useState<number | null>(null);
  const snap = useDimensionSnap();
  const dragging = useRef(false);
  const prefix = useMemo(() => featureListAt(features, path).slice(0, start.index ?? undefined), [features, path, start.index]);
  const snapshot = usePickGeometry(prefix, true);
  const geometry = snapshot?.geometry;
  const stock = useMemo(() => {
    const base = withFeatures(module, prefix);
    return geometry ? { ...base, solid: { ...base.solid!, derived: geometry.derived } } : base;
  }, [module, prefix, geometry]);
  const feature = useMemo((): Finish | null => {
    if (!geometry || selected === null) return null;
    const near = typeof selected === 'number' ? geometry.topology.edges[selected]?.pickPoint : undefined;
    if (typeof selected === 'number' && !near) return null;
    const edges = selected === 'existing' ? start.feature.edges : near ? { near } : undefined;
    return start.feature.op === 'fillet' ? { op: 'fillet', radius: size, edges } : { op: 'chamfer', distance: size, edges };
  }, [geometry, selected, size, start.feature]);
  const history = useMemo(() => feature && !picking ? editFeatureList(features, path, (list) => applyFeatureAt(list, start.index, feature)) : null, [feature, features, path, picking, start.index]);
  const proposed = useMemo(() => history && withFeatures(module, history), [history, module]);
  const local = useMemo(() => history && path.length ? withFeatures(module, featureListAt(history, path)) : null, [history, path, module]);
  const checked = useKernelPreview(proposed);
  const localPreview = useKernelPreview(local);
  const preview = local ? localPreview : checked;
  const display = preview.measured ? preview : { def: stock, measured: geometry?.derived ?? null, error: snapshot?.error ?? null };
  const error = snapshot?.error || preview.error || checked.error;
  const valid = !!feature && !!preview.measured && !!checked.measured && !locked && !picking;
  const label = start.feature.op === 'fillet' ? 'Fillet' : 'Chamfer';
  const hovered = hover === null ? null : geometry?.topology.edges[hover];
  const ruler = useMemo(() => {
    if (!geometry || picking) return null;
    const exact = start.feature.edges?.near;
    const index = typeof selected === 'number' ? selected : selected === 'existing'
      ? geometry.topology.edges.findIndex((edge) => exact && edge.pickPoint?.every((v, i) => Math.abs(v - exact[i]) < .001))
      : geometry.topology.edges.findIndex((edge) => edge.pickPoint);
    return finishDimension(geometry.topology, index);
  }, [geometry, picking, selected, start.feature]);
  function choose(i: number | 'all' | 'existing') { finishEdits.set({ ...values, selected: i }); setPicking(false); setHover(null); }
  useEffect(() => {
    window.addEventListener('rs:escape', onCancel);
    return () => window.removeEventListener('rs:escape', onCancel);
  }, [onCancel]);
  return <>
    <ModelViewport module={display.def} preview={display} name={module.name} locked={locked} featurePreview frameBounds={geometry?.derived.bounds} picking={picking && !!geometry}
      pickHint={hovered && hover !== null ? `Edge ${hover + 1} · ${hovered.length_mm} mm` : 'Click the edge to finish'} onCancelPick={onCancel} cancelPickLabel="Cancel">
      {picking && geometry && !locked && <PickableEdges stock={stock} topology={geometry.topology} active={hover ?? (typeof selected === 'number' ? selected : null)} onHover={setHover} onPick={choose} />}
      {ruler && !locked && <DimensionGrip {...ruler} label={start.feature.op === 'fillet' ? 'Fillet radius' : 'Chamfer distance'} alwaysShow snap={snap} value={size}
        onDrag={() => { dragging.current = false; }} onChange={(size) => {
          if (dragging.current) finishEdits.useHistory.setState({ current: { ...values, size } });
          else { finishEdits.set({ ...values, size }); dragging.current = true; }
        }} />}
    </ModelViewport>
    <aside className="cad-inspector" aria-label={label + ' settings'}>
      <header><CadToolIcon name={start.feature.op} size={22} /><h2>{label}</h2></header>
      <fieldset className="cad-inspector-scroll" disabled={locked}>
        <div className="cad-properties cad-finishing">
          <Dimension label={start.feature.op === 'fillet' ? 'Radius' : 'Distance'} value={size} min={0.001} onChange={(n) => finishEdits.set({ ...values, size: n })} />
          <label className="cad-dimension"><span>Edges</span><select className="input" value={selected ?? ''} disabled={!geometry} onChange={(e) => choose(e.target.value === 'all' || e.target.value === 'existing' ? e.target.value : Number(e.target.value))}>
            <option value="" disabled>Pick on model</option><option value="all">All edges</option>
            {initial.selected === 'existing' && <option value="existing">Saved edge selection</option>}
            {geometry?.topology.edges.map((edge, i) => <option key={i} value={i} disabled={!edge.pickPoint}>Edge {i + 1} · {edge.length_mm} mm</option>)}
          </select></label>
          {!picking && <button type="button" className="btn sm" onClick={() => setPicking(true)}><MousePointer2 size={14} />Pick another edge</button>}
          <div role="status" className="cad-note">{error || (!geometry ? 'Loading edges…' : !picking && !valid && !locked ? 'Checking solid…' : '')}</div>
        </div>
      </fieldset>
      <footer className="cad-finish-actions"><button type="button" className="btn sm" onClick={onCancel}><X size={14} />Cancel</button>
        <button type="button" className="btn sm primary" disabled={!valid} onClick={() => { if (valid) onApply(feature); }}><Check size={14} />Apply {label.toLowerCase()}</button></footer>
    </aside>
  </>;
}
