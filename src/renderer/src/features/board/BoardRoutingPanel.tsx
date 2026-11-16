import { X } from 'lucide-react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { pcbNetRules } from '@core/pcbNetRules';
import { pcbUnits, formatPcbLength, formatPcbValue } from '@core/pcbUnits';
import type { NativeRouteMeasurements } from '@core/pcbNativeRouting';
import type { PcbViewSettings } from '@core/pcbView';
import type { ModuleLookup, Project } from '@core/types';
import { boardLayerName } from './layerPresentation';
import { BoardPairSettings } from './BoardPairSettings';
import { BoardTuningSettings } from './BoardTuningSettings';
import { RoutingNumberField } from './RoutingNumberField';
import type { RoutingSettingsTab } from './BoardRoutingBar';

interface Props { project: Project; lookup: ModuleLookup; boardId: string; view: PcbViewSettings; tab: RoutingSettingsTab; active: boolean; saving: boolean; native: boolean; netId?: string; activeWidth?: number; measurements?: NativeRouteMeasurements; changeView(patch: Partial<PcbViewSettings>): void; selectTab(tab: RoutingSettingsTab): void; close(): void }
const TABS = ['route', 'pairs', 'tuning'] as const;

/** Optional local settings replace the Properties panel instead of stacking more panels. */
export function BoardRoutingPanel({ project, lookup, boardId, view, tab: requestedTab, active, saving, native, netId, activeWidth, measurements, changeView, selectTab, close }: Props) {
  const { copperLayers, rules } = pcbConfiguration(project.pcb);
  const units = pcbUnits(project.pcb);
  const tab = native ? requestedTab : 'route';
  const applied = netId && project.nets.some((net) => net.id === netId) ? pcbNetRules(project, lookup, netId) : null;
  const className = applied?.classId ? project.pcb.netClasses?.classes.find((entry) => entry.id === applied.classId)?.name : null;
  return <aside className="pcb-context pcb-routing-panel" aria-label="Routing settings panel">
    <header><h3>Routing</h3><button className="icon-btn" aria-label="Close routing settings" onClick={close}><X size={15} /></button></header>
    <div className="pcb-nav-tabs" role="tablist" aria-label="Routing settings" onKeyDown={(event) => {
      const i = TABS.indexOf(tab), next = event.key === 'ArrowRight' ? TABS[(i + 1) % 3] : event.key === 'ArrowLeft' ? TABS[(i + 2) % 3] : null;
      if (next) { event.preventDefault(); selectTab(next); event.currentTarget.querySelector<HTMLButtonElement>('#pcb-routing-tab-' + next)?.focus(); }
    }}>{TABS.filter((item) => native || item === 'route').map((item) => <button key={item} id={'pcb-routing-tab-' + item} role="tab" aria-controls={'pcb-routing-panel-' + item} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1} className={tab === item ? 'active' : ''} onClick={() => selectTab(item)}>{item === 'route' ? 'Route' : item === 'pairs' ? 'Pairs' : 'Tuning'}</button>)}</div>
    <div className="pcb-context-scroll" role="tabpanel" id={'pcb-routing-panel-' + tab} aria-labelledby={'pcb-routing-tab-' + tab}>
      {tab === 'pairs' ? <BoardPairSettings project={project} boardId={boardId} view={view} disabled={active || saving} changeView={changeView} /> : tab === 'tuning' ? <BoardTuningSettings project={project} boardId={boardId} view={view} netId={netId} active={active} saving={saving} measurements={measurements} changeView={changeView} /> : <>
        {native && !view.routeOperation.startsWith('tune-') && <label className="pcb-routing-field"><span>Behavior</span><select aria-label="Routing behavior" value={view.routeBehavior} disabled={active || saving} onChange={(event) => changeView({ routeBehavior: event.target.value as PcbViewSettings['routeBehavior'], ...(event.target.value !== 'highlight' && view.routeMode === 'free' ? { routeMode: '45' } : {}) })}><option value="shove">Push &amp; Shove</option><option value="walkaround">Walk around</option><option value="highlight">Highlight collisions</option></select></label>}
        {(!native || view.routeOperation === 'single') && <label className="pcb-routing-field"><span>Angle</span><select aria-label="Routing angle" value={view.routeMode} disabled={active || saving} onChange={(event) => changeView({ routeMode: event.target.value as PcbViewSettings['routeMode'] })}><option value="45">45°</option><option value="orthogonal">Orthogonal</option><option value="free" disabled={native && view.routeBehavior !== 'highlight'}>Free angle</option></select></label>}
        {(!native || view.routeOperation === 'single') && <RoutingNumberField units={units} label={'Width · ' + units} value={view.routeWidth} placeholder={'Net rule: ' + formatPcbLength(applied?.trackWidth ?? activeWidth ?? rules.signalWidth, units)} disabled={saving} min={applied?.minWidth ?? .1} max={applied?.maxWidth ?? 10} change={(value) => changeView({ routeWidth: value })} />}
        <label className="pcb-routing-field"><span>Grid</span><select aria-label="Routing grid" value={view.routeGrid} disabled={saving} onChange={(event) => changeView({ routeGrid: Number(event.target.value) })}>{[...new Set([.1, .25, .5, 1, 2.54, view.routeGrid])].sort((a, b) => a - b).map((grid) => <option key={grid} value={grid}>{formatPcbLength(grid, units)}</option>)}</select></label>
        {(!native || !view.routeOperation.startsWith('tune-')) && <label className="pcb-routing-field"><span>Via to</span><select aria-label="Via destination copper layer" value={view.routeViaLayer} disabled={saving || active && view.routeOperation.startsWith('tune-')} onChange={(event) => changeView({ routeViaLayer: event.target.value as PcbViewSettings['activeLayer'] })}>{copperLayers.filter((layer) => layer !== view.activeLayer).map((layer) => <option key={layer} value={layer}>{boardLayerName(layer)}</option>)}</select></label>}
        <details className="pcb-property-fold"><summary>{className ? className + ' rules' : 'Board rules'}</summary><dl>{applied && <><dt>Width range</dt><dd>{formatPcbValue(applied.minWidth, units)}–{formatPcbLength(applied.maxWidth, units)}</dd></>}<dt>Clearance</dt><dd>{formatPcbLength(applied?.clearance ?? rules.clearance, units)}</dd><dt>Via / drill</dt><dd>{formatPcbValue(applied?.viaDiameter ?? rules.viaDiameter, units)} / {formatPcbLength(applied?.viaDrill ?? rules.viaDrill, units)}</dd></dl></details>
      </>}
    </div>
  </aside>;
}
