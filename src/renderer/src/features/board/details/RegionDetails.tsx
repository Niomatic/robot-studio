import { type CSSProperties, type ReactNode, useState } from 'react';
import { Ban, Check, CircleDot, Grip, Info, Layers2, LockKeyhole, PenLine, Plug, RefreshCw, Scissors, Shield, Spline, SquareDashed, Trash2, UnlockKeyhole, X } from 'lucide-react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { PCB_ZONE_CONNECTIONS, type PcbKeepout, type PcbZone, type PcbZoneFill } from '@core/pcbZones';
import { formatPcbLength, formatPcbValue, pcbUnitLabel, pcbUnits } from '@core/pcbUnits';
import type { Project } from '@core/types';
import { Tabs } from '@/ui/Tabs';
import { TextField } from '@/ui/TextField';
import { NumberField } from '@/ui/NumberField';
import { Block, Fact, Stat } from '@/features/details/blocks';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { PcbNumberInput } from '../PcbNumberInput';
import type { BoardZonesController } from '../useBoardZones';
import { ConnectionIcon, ConnectionPicture, RegionPicture } from './regionArt';
import { CONNECTION_INFO, polygonArea, REGION_TABS, regionTabShown, type RegionTab } from './regionModel';
import '@/features/details/details.css';
import './pcbDetails.css';

interface Props {
  /** The board's own project (projectForBoard). */
  project: Project; zones: BoardZonesController;
  status: 'unfilled' | 'stale' | 'current'; fill: PcbZoneFill | null;
  close(): void; rebuild(): void; editBoundary(): void; addCutout(): void;
}

const TAB: Record<RegionTab, { label: string; icon: ReactNode; title: string }> = {
  overview: { label: 'Overview', icon: <Info size={14} />, title: 'What the region is and what copper it has' },
  connection: { label: 'Clearance', icon: <Plug size={14} />, title: 'How far it keeps from foreign copper, and how it meets its pads' },
  fill: { label: 'Fill', icon: <Layers2 size={14} />, title: 'How KiCad fills it: width, islands, corners, order' },
  restrictions: { label: 'Keep out', icon: <Ban size={14} />, title: 'What it keeps out, and on which layers' },
};

/**
 * A region's properties, opened by a double-click on it (brief 158): all that is defined for a pour — net, layer,
 * clearance, how it meets pads, thermal gap and spokes, width, islands, corners, order — or for a keepout, each shown
 * with a picture. Edits are a draft until Apply stores them as one guarded Undo step; the regions are rebuilt after.
 */
export function RegionDetails({ project, zones, status, fill, close, rebuild, editBoundary, addCutout }: Props) {
  const [own, setOwn] = useState<RegionTab | null>(null);
  const region = zones.draft?.region ?? zones.selected;
  if (!region) return null;
  const kind = region.kind, tab = regionTabShown(kind, own), units = pcbUnits(project.pcb), length = (mm: number) => formatPcbLength(mm, units);
  const zone = kind === 'zone' ? region.value as PcbZone : null, keepout = kind === 'keepout' ? region.value as PcbKeepout : null;
  const locked = !!region.value.locked, editing = !!zones.draft && zones.draft.mode === 'properties', disabled = locked || zones.saving || !!zones.draft && zones.draft.mode !== 'properties';
  const patchZone = (patch: Partial<PcbZone>) => { if (zone) zones.edit({ kind: 'zone', value: { ...zone, ...patch } }); };
  const patchKeepout = (patch: Partial<PcbKeepout>) => { if (keepout) zones.edit({ kind: 'keepout', value: { ...keepout, ...patch } }); };
  const layers = pcbConfiguration(project.pcb).copperLayers;
  const color = zone ? boardLayerColor(zone.layer) : 'var(--err)';
  const copper = zone ? fill?.zones.find((entry) => entry.zoneId === zone.id)?.polygons ?? [] : [];
  const net = zone && project.nets.find((item) => item.id === zone.netId);
  const area = polygonArea(region.value.polygon), copperArea = copper.reduce((sum, polygon) => sum + polygonArea(polygon), 0);
  const area2 = (mm2: number) => `${Number(formatPcbValue(mm2, units, 2)).toLocaleString('en-US', { maximumFractionDigits: units === 'in' ? 3 : 0 })} ${pcbUnitLabel(units, 2)}`;
  const number = (value: number, set: (mm: number) => void, min: number, max: number, title: string) => <PcbNumberInput className="input num" required units={units} value={value} onCommit={(next) => { if (next !== null) set(next); }} min={min} max={max} step={.05} title={title} />;
  const fillState = !zone ? null : status === 'current' ? copper.length ? 'Filled · up to date' : 'Filled · no copper left in it' : copper.length ? 'Out of date · its last fill is shown' : 'Not built yet';
  return <aside className="pcbd float pcbr" aria-label="Region properties">
    <header className="dt-head">
      <span className="dt-ico" style={{ '--dt-tint': color } as CSSProperties}>{zone ? <Layers2 size={19} /> : <Shield size={19} />}</span>
      <div className="grow">
        <div className="dt-name"><TextField className="pcbr-name" value={region.value.name} onCommit={(name) => zone ? patchZone({ name }) : patchKeepout({ name })} /></div>
        <div className="dt-sub"><span className="path">{zone ? `Copper pour · ${net?.name ?? zone.netId} · ${boardLayerName(zone.layer)}` : `Keepout · ${keepout!.layers.length === layers.length ? 'all copper layers' : keepout!.layers.map(boardLayerName).join(', ')}`}</span><span className="badge">{region.value.id}</span></div>
      </div>
      <button className="icon-btn" title={locked ? 'Unlock to edit' : 'Lock its outline and settings'} aria-label={locked ? 'Unlock region' : 'Lock region'} disabled={zones.saving || !!zones.draft} onClick={() => void zones.toggleLock()}>{locked ? <LockKeyhole size={15} /> : <UnlockKeyhole size={15} />}</button>
      <button className="icon-btn" title="Close (Esc)" aria-label="Close region properties" onClick={close}><X size={15} /></button>
    </header>
    <Tabs className="dt-tabs" label="Region properties" tabs={REGION_TABS[kind].map((id) => ({ id, ...TAB[id] }))} tab={tab} onPick={(id) => setOwn(id as RegionTab)} />
    <div className="dt-body" role="tabpanel" key={`${kind}:${region.value.id}:${tab}`}>
      {tab === 'overview' && <>
        <figure className="pcbd-figure"><RegionPicture outline={region.value.polygon} copper={copper} board={project.pcb} color={color} stale={status !== 'current'} keepout={!zone} /><figcaption>{zone ? fillState : 'Hatched: kept clear'}</figcaption></figure>
        <div className="dt-stats">
          <Stat icon={<SquareDashed size={13} />} label="Area" value={area2(area)} sub={`${region.value.polygon.outer.length} corners · ${region.value.polygon.holes.length} cutouts`} />
          {zone ? <Stat icon={<Layers2 size={13} />} label="Copper" value={copper.length ? area2(copperArea) : '—'} sub={copper.length ? `${Math.round(copperArea / Math.max(area, 1e-9) * 100)} % of it · ${copper.length} island${copper.length === 1 ? '' : 's'}` : 'not filled yet'} />
            : <Stat icon={<Ban size={13} />} label="Keeps out" value={(['tracks', 'vias', 'pads', 'pours'] as const).filter((key) => keepout![key]).length} sub={(['tracks', 'vias', 'pads', 'pours'] as const).filter((key) => keepout![key]).join(', ')} />}
        </div>
        {zone && status !== 'current' && <Block tone="warn" title="Out of date"><p className="dt-note">The board changed since KiCad last filled its regions. Rebuild them to see this pour's copper as it is now.</p><button className="btn sm primary" disabled={!!zones.draft} onClick={rebuild}><RefreshCw size={12} />Rebuild regions</button></Block>}
        {zone && <Block title="Net and layer">
          <div className="pcbr-fields"><label><span>Net</span><select disabled={disabled} value={zone.netId} onChange={(event) => patchZone({ netId: event.target.value })}>{project.nets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label><span>Layer</span><select disabled={disabled} value={zone.layer} onChange={(event) => patchZone({ layer: event.target.value as PcbZone['layer'] })}>{layers.map((layer) => <option key={layer} value={layer}>{boardLayerName(layer)}</option>)}</select></label></div>
        </Block>}
        <Block title="Outline"><div className="pcbr-actions"><button className="btn sm" disabled={disabled || editing} onClick={editBoundary}><PenLine size={12} />Edit outline</button><button className="btn sm" disabled={disabled || editing} onClick={addCutout}><Scissors size={12} />Add cutout</button><button className="btn sm danger" disabled={disabled || editing} onClick={() => void zones.remove()}><Trash2 size={12} />Delete</button></div></Block>
      </>}
      {zone && tab === 'connection' && <>
        <figure className="pcbd-figure"><ConnectionPicture connection={zone.connection} clearance={zone.clearance} thermalGap={zone.thermalGap} spokeWidth={zone.thermalSpokeWidth} color={color} label={length} /></figure>
        <Block title="Pad connection">
          <div className="pcbr-choices" role="radiogroup" aria-label="Pad connection">{PCB_ZONE_CONNECTIONS.map((connection) => <button key={connection} role="radio" aria-checked={zone.connection === connection} className={'pcbr-choice ' + (zone.connection === connection ? 'on' : '')} disabled={disabled} title={CONNECTION_INFO[connection].what} onClick={() => patchZone({ connection })}><ConnectionIcon connection={connection} /><span>{CONNECTION_INFO[connection].label}</span></button>)}</div>
          <p className="dt-note">{CONNECTION_INFO[zone.connection].what}</p>
        </Block>
        <Block title="Distances">
          <div className="pcbr-fields">
            <label><span>Clearance · {units}</span>{number(zone.clearance, (clearance) => patchZone({ clearance }), .1, 10, 'How far the pour keeps from copper of other nets')}</label>
            {zone.connection !== 'solid' && zone.connection !== 'none' && <><label><span>Thermal gap · {units}</span>{number(zone.thermalGap, (thermalGap) => patchZone({ thermalGap }), .1, 10, 'The gap round a pad its spokes cross')}</label>
              <label><span>Spoke width · {units}</span>{number(zone.thermalSpokeWidth, (thermalSpokeWidth) => patchZone({ thermalSpokeWidth }), .1, 10, 'The width of each spoke to a pad')}</label></>}
          </div>
        </Block>
      </>}
      {zone && tab === 'fill' && <>
        <Block title="Copper">
          <div className="pcbr-fields">
            <label><span>Minimum width · {units}</span>{number(zone.minThickness, (minThickness) => patchZone({ minThickness }), .1, 10, 'Copper narrower than this is not poured')}</label>
            <label><span>Priority</span><NumberField value={zone.priority} onCommit={(priority) => patchZone({ priority })} min={0} max={1000} step={1} title="Where pours overlap, the higher priority is filled first and the other keeps its clearance from it" /></label>
          </div>
          <p className="dt-note">Where two pours overlap, the one with the higher priority is filled first.</p>
        </Block>
        <Block title="Islands">
          <div className="pcbr-segment" role="radiogroup" aria-label="Isolated islands">{([['always', 'Remove all'], ['area', 'Below an area'], ['never', 'Keep']] as const).map(([value, label]) => <button key={value} role="radio" aria-checked={zone.islandRemoval === value} className={zone.islandRemoval === value ? 'on' : ''} disabled={disabled} onClick={() => patchZone({ islandRemoval: value })}>{label}</button>)}</div>
          {zone.islandRemoval === 'area' && <div className="pcbr-fields"><label><span>Minimum island area · {pcbUnitLabel(units, 2)}</span><PcbNumberInput className="input num" required units={units} dimension={2} value={zone.minIslandArea} onCommit={(minIslandArea) => { if (minIslandArea !== null) patchZone({ minIslandArea }); }} min={0} max={1000000} step={1} title="Islands smaller than this are removed" /></label></div>}
          <p className="dt-note">An island is copper of the pour that touches no pad of its net.</p>
        </Block>
        <Block title="Corners">
          <div className="pcbr-segment" role="radiogroup" aria-label="Corner smoothing">{([[undefined, 'Sharp'], ['chamfer', 'Chamfered'], ['fillet', 'Rounded']] as const).map(([value, label]) => <button key={label} role="radio" aria-checked={zone.smoothing === value} className={zone.smoothing === value ? 'on' : ''} disabled={disabled} onClick={() => patchZone(value ? { smoothing: value, smoothingRadius: zone.smoothingRadius ?? .5 } : { smoothing: undefined, smoothingRadius: undefined })}>{label}</button>)}</div>
          {zone.smoothing && <div className="pcbr-fields"><label><span>{zone.smoothing === 'fillet' ? 'Radius' : 'Chamfer'} · {units}</span>{number(zone.smoothingRadius ?? .5, (smoothingRadius) => patchZone({ smoothingRadius }), .05, 50, 'How much KiCad takes off each corner of the outline')}</label></div>}
        </Block>
      </>}
      {keepout && tab === 'restrictions' && <>
        <Block title="Keeps out">
          <div className="pcbr-choices" role="group" aria-label="What the keepout keeps out">{([['tracks', 'Tracks', <Spline key="t" size={18} />], ['vias', 'Vias', <CircleDot key="v" size={18} />], ['pads', 'Pads', <Grip key="p" size={18} />], ['pours', 'Copper pours', <Layers2 key="c" size={18} />]] as const).map(([key, label, icon]) => <button key={key} role="checkbox" aria-checked={keepout[key]} className={'pcbr-choice ' + (keepout[key] ? 'on' : '')} disabled={disabled} onClick={() => patchKeepout({ [key]: !keepout[key] })}>{icon}<span>{label}</span></button>)}</div>
        </Block>
        <Block title="On layers">
          <div className="pcbr-layers">{layers.map((layer) => <button key={layer} aria-pressed={keepout.layers.includes(layer)} className={keepout.layers.includes(layer) ? 'on' : ''} disabled={disabled || keepout.layers.length === 1 && keepout.layers.includes(layer)} onClick={() => patchKeepout({ layers: keepout.layers.includes(layer) ? keepout.layers.filter((item) => item !== layer) : layers.filter((item) => item === layer || keepout.layers.includes(item)) })}><i style={{ background: boardLayerColor(layer) }} />{boardLayerName(layer)}</button>)}</div>
        </Block>
      </>}
      {zone && <Block title="Summary"><Fact k="Net">{net?.name ?? zone.netId}</Fact><Fact k="Clearance">{length(zone.clearance)}</Fact><Fact k="Pads">{CONNECTION_INFO[zone.connection].label}</Fact></Block>}
    </div>
    {(editing || zones.error) && <footer className="pcbr-footer">
      {zones.error && <div className="pcb-zone-error" role="alert">{zones.error}</div>}
      {editing && <div className="pcbr-actions"><span className="pcbr-pending">Changes not stored yet</span><button className="btn sm primary" disabled={zones.saving} onClick={() => void zones.finish()}><Check size={12} />{zones.saving ? 'Storing…' : 'Apply'}</button><button className="btn sm" disabled={zones.saving} onClick={zones.cancel}>Cancel</button></div>}
    </footer>}
  </aside>;
}
