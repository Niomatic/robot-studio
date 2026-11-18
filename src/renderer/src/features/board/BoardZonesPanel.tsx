import { useEffect, useState } from 'react';
import { Check, Layers2, LockKeyhole, RefreshCw, Shield, Trash2, UnlockKeyhole, X } from 'lucide-react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbKeepout, PcbZone, PcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import { NumberField } from '@/ui/NumberField';
import { TextField } from '@/ui/TextField';
import { boardLayerName } from './layerPresentation';
import { pcbUnits, pcbUnitLabel } from '@core/pcbUnits';
import { PcbNumberInput } from './PcbNumberInput';
import type { BoardZonesController } from './useBoardZones';
import { BoardFinishingForm } from './BoardFinishingForm';
import { BoardFinishingRows } from './BoardFinishingRows';
import { stitchableNets, useBoardFinishing, type FinishSelection } from './useBoardFinishing';
import './pcbZones.css';

interface Props { project: Project; boardId: string; view: PcbViewSettings; zones: BoardZonesController; status: 'unfilled' | 'stale' | 'current'; fill: PcbZoneFill | null; select(kind: 'zone' | 'keepout', id: string): void; clearRegion(): void; start(kind: 'pour' | 'keepout'): void; close(): void }
export function BoardZonesPanel({ project, boardId, view, zones, status, fill, select, clearRegion, start, close }: Props) {
  const [finish, setFinish] = useState<FinishSelection | null>(null), finishing = useBoardFinishing(project, boardId);
  useEffect(() => { if (view.selectedRegion) setFinish(null); }, [view.selectedRegion?.kind, view.selectedRegion?.id]);
  const pickFinish = (value: FinishSelection) => { zones.cancel(); clearRegion(); setFinish(value); };
  const stitchable = stitchableNets(project).length > 0;
  const current = zones.draft?.region ?? zones.selected, locked = !!current?.value.locked, disabled = locked || zones.saving;
  const zone = current?.kind === 'zone' ? current.value : null, keepout = current?.kind === 'keepout' ? current.value : null;
  const layers = pcbConfiguration(project.pcb).copperLayers;
  const units = pcbUnits(project.pcb);
  const patchZone = (patch: Partial<PcbZone>) => { if (zone) zones.edit({ kind: 'zone', value: { ...zone, ...patch } }); };
  const patchKeepout = (patch: Partial<PcbKeepout>) => { if (keepout) zones.edit({ kind: 'keepout', value: { ...keepout, ...patch } }); };
  const fillLabel = zones.filling ? 'Rebuilding…' : status === 'current' ? 'Rebuild regions' : status === 'stale' ? 'Rebuild regions' : 'Build regions';
  return <aside className="pcb-context pcb-zones-panel" aria-label="Zones panel">
    <header><h3>Zones</h3><button className="icon-btn" aria-label="Close Zones panel" disabled={zones.saving} onClick={close}><X size={15} /></button></header>
    <div className="pcb-zone-list">
      {(project.pcb.zones ?? []).map((item) => { const empty = fill?.zones.find((entry) => entry.zoneId === item.id)?.polygons.length === 0; return <button key={item.id} className={'pcb-zone-row ' + (view.selectedRegion?.kind === 'zone' && view.selectedRegion.id === item.id ? 'active' : '')} onClick={() => select('zone', item.id)}><Layers2 size={14} /><span><b>{item.name}</b><small>{project.nets.find((net) => net.id === item.netId)?.name ?? item.netId} · {boardLayerName(item.layer)}{item.locked ? ' · Locked' : ''}</small></span><span className={'pcb-zone-state ' + (status === 'current' && !empty ? 'current' : '')} title={empty ? 'Native filling left no copper in this region' : undefined}>{empty ? 'Empty' : status === 'current' ? 'Filled' : fill?.zones.some((entry) => entry.zoneId === item.id) ? 'Out of date' : 'Not built'}</span></button>; })}
      {(project.pcb.keepouts ?? []).map((item) => <button key={item.id} className={'pcb-zone-row ' + (view.selectedRegion?.kind === 'keepout' && view.selectedRegion.id === item.id ? 'active' : '')} onClick={() => select('keepout', item.id)}><Shield size={14} /><span><b>{item.name}</b><small>Keepout · {item.layers.length === layers.length ? 'All copper layers' : item.layers.map(boardLayerName).join(', ')}{item.locked ? ' · Locked' : ''}</small></span></button>)}
      {!project.pcb.zones?.length && !project.pcb.keepouts?.length && <p className="pcb-zone-empty">Draw a copper pour to connect a net, or a keepout to reserve space.</p>}
      <div className="pcb-zone-actions"><button className="btn sm" disabled={zones.saving || !!zones.draft || !project.nets.length} onClick={() => start('pour')}>+ Copper pour</button><button className="btn sm" disabled={zones.saving || !!zones.draft} onClick={() => start('keepout')}>+ Keepout</button><button className="btn sm" disabled={zones.saving || !!zones.draft || !stitchable} title={stitchable ? 'Tie a net\'s pours on several layers together with vias' : 'Stitching needs a net poured on two or more layers'} onClick={() => pickFinish({ kind: 'stitching', id: null })}>+ Via stitching</button></div>
    </div>
    <BoardFinishingRows project={project} fill={fill} selected={finish} finishing={finishing} select={pickFinish} />
    <div className="pcb-context-scroll pcb-zone-form">
      {current ? <>
        <div className="pcb-zone-note"><span>{zones.draft?.expected === null ? 'New region' : current.value.id}</span><span style={{ marginLeft: 'auto' }}>{current.value.polygon.outer.length} corners · {current.value.polygon.holes.length} cutouts</span></div>
        <fieldset className="pcb-zone-fields" disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className="pcb-zone-field full"><span>Name</span><TextField value={current.value.name} onCommit={(name) => zone ? patchZone({ name }) : patchKeepout({ name })} /></label>
          {zone && <>
            <label className="pcb-zone-field"><span>Net</span><select aria-label="Copper pour net" value={zone.netId} onChange={(event) => patchZone({ netId: event.target.value })}>{project.nets.map((net) => <option key={net.id} value={net.id}>{net.name}</option>)}</select></label>
            <label className="pcb-zone-field"><span>Layer</span><select aria-label="Copper pour layer" value={zone.layer} onChange={(event) => patchZone({ layer: event.target.value as PcbZone['layer'] })}>{layers.map((layer) => <option key={layer} value={layer}>{boardLayerName(layer)}</option>)}</select></label>
            <label className="pcb-zone-field"><span>Clearance · {units}</span><PcbNumberInput className="input num" required units={units} title={'Copper pour clearance in ' + units} value={zone.clearance} onCommit={(clearance) => { if (clearance !== null) patchZone({ clearance }); }} step={.05} min={.1} max={10} /></label>
            <label className="pcb-zone-field"><span>Connection</span><select aria-label="Zone pad connection" value={zone.connection} onChange={(event) => patchZone({ connection: event.target.value as PcbZone['connection'] })}><option value="thermal">Thermal relief</option><option value="solid">Solid</option></select></label>
          </>}
          {keepout && <div className="full" style={{ gridColumn: '1/-1' }}><div className="pcb-zone-field"><span>Keep clear of</span><div className="pcb-zone-checks">{(['tracks', 'vias', 'pads', 'pours'] as const).map((key) => <label className="pcb-zone-check" key={key}><input type="checkbox" checked={keepout[key]} onChange={(event) => patchKeepout({ [key]: event.target.checked })} />{key === 'pours' ? 'Copper pours' : key[0].toUpperCase() + key.slice(1)}</label>)}</div></div><div className="pcb-zone-field" style={{ marginTop: 15 }}><span>Copper layers</span><div className="pcb-zone-checks">{layers.map((layer) => <label className="pcb-zone-check" key={layer}><input type="checkbox" checked={keepout.layers.includes(layer)} onChange={(event) => patchKeepout({ layers: event.target.checked ? [...keepout.layers, layer] : keepout.layers.filter((item) => item !== layer) })} />{boardLayerName(layer)}</label>)}</div></div></div>}
        </fieldset>
        <details className="pcb-property-fold"><summary>{zone ? 'Advanced fill settings' : 'Boundary details'}</summary>
          {zone && <fieldset disabled={disabled} className="pcb-zone-fields" style={{ border: 0, padding: '12px 0 0', margin: 0 }}>
            <label className="pcb-zone-field"><span>Priority</span><NumberField value={zone.priority} onCommit={(priority) => patchZone({ priority })} min={0} max={1000} step={1} title="Zone priority" /></label>
            <label className="pcb-zone-field"><span>Minimum width · {units}</span><PcbNumberInput className="input num" required units={units} value={zone.minThickness} onCommit={(minThickness) => { if (minThickness !== null) patchZone({ minThickness }); }} min={.1} max={10} step={.05} title={'Zone minimum copper width in ' + units} /></label>
            {zone.connection === 'thermal' && <><label className="pcb-zone-field"><span>Thermal gap · {units}</span><PcbNumberInput className="input num" required units={units} value={zone.thermalGap} onCommit={(thermalGap) => { if (thermalGap !== null) patchZone({ thermalGap }); }} min={.1} max={10} step={.05} title={'Thermal gap in ' + units} /></label><label className="pcb-zone-field"><span>Spoke width · {units}</span><PcbNumberInput className="input num" required units={units} value={zone.thermalSpokeWidth} onCommit={(thermalSpokeWidth) => { if (thermalSpokeWidth !== null) patchZone({ thermalSpokeWidth }); }} min={.1} max={10} step={.05} title={'Thermal spoke width in ' + units} /></label></>}
            <label className="pcb-zone-field full"><span>Remove isolated islands</span><select aria-label="Zone island removal" value={zone.islandRemoval} onChange={(event) => patchZone({ islandRemoval: event.target.value as PcbZone['islandRemoval'] })}><option value="always">All isolated islands</option><option value="area">Below minimum area</option><option value="never">Keep islands</option></select></label>
            {zone.islandRemoval === 'area' && <label className="pcb-zone-field full"><span>Minimum island area · {pcbUnitLabel(units, 2)}</span><PcbNumberInput className="input num" required units={units} dimension={2} value={zone.minIslandArea} onCommit={(minIslandArea) => { if (minIslandArea !== null) patchZone({ minIslandArea }); }} min={0} max={1000000} step={1} title={'Minimum island area in ' + pcbUnitLabel(units, 2)} /></label>}
          </fieldset>}
          {current.value.polygon.holes.map((hole, index) => <div className="pcb-zone-note" key={index} style={{ marginTop: 10 }}><span>Cutout {index + 1} · {hole.length} corners</span><button className="icon-btn" title={'Remove cutout ' + (index + 1)} aria-label={'Remove cutout ' + (index + 1)} disabled={disabled} onClick={() => zones.polygon({ ...current.value.polygon, holes: current.value.polygon.holes.filter((_, i) => i !== index) })}><Trash2 size={12} /></button></div>)}
        </details>
        {locked && <div className="pcb-zone-note"><LockKeyhole size={13} />Unlock this region before editing its settings or boundary.</div>}
      </> : finish ? <BoardFinishingForm project={project} selected={finish} finishing={finishing} done={(id) => setFinish(id ? { kind: 'stitching', id } : null)} /> : <p className="pcb-zone-empty">Select a region in the list or on its boundary to inspect it.</p>}
    </div>
    <footer className="pcb-zone-footer">
      {zones.error && <div className="pcb-zone-error" role="alert">{zones.error}</div>}
      {current && <div className="pcb-zone-actions">
        {zones.draft ? <><button className="btn sm primary" disabled={zones.saving || zones.draft.ring !== null && (zones.draft.ring === 0 ? current.value.polygon.outer : current.value.polygon.holes[zones.draft.ring - 1]).length < 3} onClick={() => void zones.finish()}><Check size={12} />{zones.saving ? 'Saving…' : 'Apply'}</button><button className="btn sm" disabled={zones.saving} onClick={zones.cancel}>Cancel</button></> : <><button className="btn sm" disabled={disabled} onClick={zones.editBoundary}>Edit boundary</button><button className="btn sm" disabled={disabled} onClick={zones.addCutout}>Add cutout</button><button className="icon-btn" aria-label={locked ? 'Unlock region' : 'Lock region'} title={locked ? 'Unlock region' : 'Lock region'} disabled={zones.saving} onClick={() => void zones.toggleLock()}>{locked ? <LockKeyhole size={14} /> : <UnlockKeyhole size={14} />}</button><button className="icon-btn" aria-label="Delete region" title="Delete region" disabled={disabled} onClick={() => void zones.remove()}><Trash2 size={14} /></button></>}
      </div>}
      {!!(project.pcb.zones?.length || project.pcb.teardrops) && <><div className={'pcb-zone-note ' + (status === 'current' ? '' : 'stale')} role="status">{zones.filling ? <RefreshCw size={13} className="spin" /> : status === 'current' ? <Check size={13} /> : <RefreshCw size={13} />}<span>{zones.filling ? 'KiCad is calculating connected copper. You can continue inspecting the board.' : status === 'current' ? 'Native copper fill is current.' : 'The regions are out of date: their last fill is shown. Rebuild them for the current copper. Only region boundaries are shown.'}</span></div><button className="btn sm" disabled={zones.filling || zones.saving || !!zones.draft} title="Fill all zones on this board (B)" onClick={() => void zones.fill()}><RefreshCw size={13} />{fillLabel}</button></>}
    </footer>
  </aside>;
}
