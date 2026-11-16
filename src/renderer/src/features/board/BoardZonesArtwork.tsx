import type { MouseEvent } from 'react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import { polygonPath } from './boardZoneDraft';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import './pcbZones.css';

interface Props { project: Project; view: PcbViewSettings; fill: PcbZoneFill | null; scale: number; interactive?: boolean; select?(kind: 'zone' | 'keepout', id: string): void }

/** Only a source-current native result becomes solid copper; stale data never paints a pour. */
export function BoardZonesArtwork({ project, view, fill, scale, interactive = true, select }: Props) {
  const enabled = pcbConfiguration(project.pcb).copperLayers;
  const visible = enabled.filter((layer) => !view.hiddenLayers.includes(layer) && (!view.singleLayer || layer === view.activeLayer));
  const click = (event: MouseEvent, kind: 'zone' | 'keepout', id: string) => { event.stopPropagation(); select?.(kind, id); };
  return <g className="pcb-zone-artwork">
    {view.showCopper && (project.pcb.zones ?? []).filter((zone) => visible.includes(zone.layer)).map((zone) => {
      const selected = view.selectedRegion?.kind === 'zone' && view.selectedRegion.id === zone.id;
      const filled = fill?.zones.find((entry) => entry.zoneId === zone.id);
      return <g key={zone.id} data-zone={zone.id} data-zone-state={filled ? 'current' : 'stale'} style={{ color: selected ? 'var(--accent)' : boardLayerColor(zone.layer), opacity: view.focusedNetId && view.focusedNetId !== zone.netId && !selected ? .15 : zone.layer === view.activeLayer ? 1 : .65 }}>
        {filled?.polygons.map((polygon, i) => <path key={i} data-zone-fill={zone.id} d={polygonPath(polygon)} fill="currentColor" fillOpacity={.22} fillRule="evenodd" pointerEvents="none" />)}
        <path className={'pcb-zone-boundary ' + (filled ? 'filled' : 'stale') + (selected ? ' selected' : '')} d={polygonPath(zone.polygon)} fill="none" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={filled ? undefined : `${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(zone.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'zone', zone.id)}><title>{zone.name + ' · ' + boardLayerName(zone.layer) + (filled ? ' · native fill current' : ' · needs refill')}</title></path>}
        {(!filled || !filled.polygons.length) && zone.polygon.outer[0] && <text className="pcb-zone-stale-label" x={zone.polygon.outer[0][0]} y={zone.polygon.outer[0][1] - 5 / scale} fontSize={10 / scale} fill="currentColor" pointerEvents="none">{zone.name} · {filled ? 'No copper' : 'Needs refill'}</text>}
      </g>;
    })}
    {(project.pcb.keepouts ?? []).filter((region) => region.layers.some((layer) => visible.includes(layer))).map((region) => {
      const selected = view.selectedRegion?.kind === 'keepout' && view.selectedRegion.id === region.id;
      return <g key={region.id} data-keepout={region.id} className={'pcb-keepout-artwork' + (selected ? ' selected' : '')}>
        <path d={polygonPath(region.polygon)} fill="currentColor" fillOpacity={.055} fillRule="evenodd" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={`${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(region.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'keepout', region.id)}><title>{region.name + ' · Keepout'}</title></path>}
      </g>;
    })}
  </g>;
}
