import type { NativeRouteMeasurements } from '@core/pcbNativeRouting';
import type { PcbRoutingRules } from '@core/pcbRoutingRules';
import type { PcbViewSettings } from '@core/pcbView';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';
import { RoutingNumberField } from './RoutingNumberField';
import { ROUTING_LABELS } from './BoardRoutingBar';
import { pcbUnits, formatPcbLength } from '@core/pcbUnits';

export function BoardTuningSettings({ project, boardId, view, netId, active, saving, measurements, changeView }: { project: Project; boardId: string; view: PcbViewSettings; netId?: string; active: boolean; saving: boolean; measurements?: NativeRouteMeasurements; changeView(patch: Partial<PcbViewSettings>): void }) {
  const paired = view.routeOperation !== 'tune-length', tuning = view.routeOperation.startsWith('tune-');
  const units = pcbUnits(project.pcb);
  const selected = netId ?? view.focusedNetId ?? '', pair = project.pcb.routing?.pairs.find((pair) => pair.id === view.routePairId || !view.routePairId && [pair.positiveNetId, pair.negativeNetId].includes(selected));
  const saved = paired ? project.pcb.routing?.pairTargets.find((target) => target.pairId === pair?.id)?.[view.routeOperation === 'tune-skew' ? 'skew' : 'length'] : project.pcb.routing?.lengthTargets.find((target) => target.netId === selected);
  const target = view.routeTarget ?? saved?.target ?? null, tolerance = view.routeTarget === null && saved ? saved.tolerance : view.routeTolerance;
  const storeTarget = async () => {
    if (target === null || paired && !pair || !paired && !selected) return;
    const routing: PcbRoutingRules = structuredClone(project.pcb.routing ?? { pairs: [], lengthTargets: [], pairTargets: [] });
    if (paired) {
      const before = routing.pairTargets.find((value) => value.pairId === pair!.id) ?? { pairId: pair!.id };
      routing.pairTargets = [...routing.pairTargets.filter((value) => value.pairId !== pair!.id), { ...before, [view.routeOperation === 'tune-skew' ? 'skew' : 'length']: { target, tolerance } }];
    } else routing.lengthTargets = [...routing.lengthTargets.filter((value) => value.netId !== selected), { netId: selected, target, tolerance }];
    await dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { routing }, expected: { routing: project.pcb.routing ?? null } });
  };
  if (!tuning) return <p className="pcb-note">Choose Tune length, Tune pair or Tune skew from the routing mode.</p>;
  return <><h4>{ROUTING_LABELS[view.routeOperation]}</h4>
    {paired ? <label className="pcb-routing-field"><span>Pair</span><select aria-label="Tuning pair" value={pair?.id ?? ''} disabled={active || saving} onChange={(event) => changeView({ routePairId: event.target.value || null, routeTarget: null })}><option value="">Choose pair…</option>{project.pcb.routing?.pairs.map((pair) => <option key={pair.id} value={pair.id}>{pair.name}</option>)}</select></label>
      : <label className="pcb-routing-field"><span>Net</span><select aria-label="Tuning net" value={selected} disabled={active || saving} onChange={(event) => changeView({ focusedNetId: event.target.value || null, routeTarget: null })}><option value="">Choose net…</option>{project.nets.map((net) => <option key={net.id} value={net.id}>{net.name}</option>)}</select></label>}
    <RoutingNumberField units={units} label={(view.routeOperation === 'tune-skew' ? 'Target P−N · ' : 'Target length · ') + units} value={target} disabled={saving} min={view.routeOperation === 'tune-skew' ? -2147 : 0} max={100000} placeholder="Set target" change={(value) => changeView({ routeTarget: value })} />
    <RoutingNumberField units={units} label={'Tolerance · ' + units} value={tolerance} disabled={saving} min={.001} max={1000} change={(value) => { if (value !== null) changeView({ routeTolerance: value, routeTarget: target }); }} />
    <RoutingNumberField units={units} label={'Spacing · ' + units} value={view.routeSpacing} disabled={saving} min={.001} max={1000} change={(value) => { if (value !== null) changeView({ routeSpacing: value }); }} />
    <details className="pcb-property-fold"><summary>Meander shape</summary><RoutingNumberField units={units} label={'Min amplitude · ' + units} value={view.routeMinAmplitude} disabled={saving} min={.001} max={1000} change={(value) => { if (value !== null) changeView({ routeMinAmplitude: value }); }} /><RoutingNumberField units={units} label={'Max amplitude · ' + units} value={view.routeMaxAmplitude} disabled={saving} min={.001} max={1000} change={(value) => { if (value !== null) changeView({ routeMaxAmplitude: value }); }} /></details>
    <button className="btn sm" disabled={active || saving || target === null || (paired ? !pair : !selected)} onClick={() => void storeTarget()}>Save target as board rule</button>
    {measurements && <dl className="pcb-routing-lengths">{measurements.positiveLength !== undefined && <><dt>Positive</dt><dd>{formatPcbLength(measurements.positiveLength, units)}</dd></>}{measurements.negativeLength !== undefined && <><dt>Negative</dt><dd>{formatPcbLength(measurements.negativeLength, units)}</dd></>}{measurements.length !== undefined && <><dt>Length</dt><dd>{formatPcbLength(measurements.length, units)}</dd></>}{measurements.skew !== undefined && <><dt>Skew P−N</dt><dd>{formatPcbLength(measurements.skew, units)}</dd></>}</dl>}
  </>;
}
