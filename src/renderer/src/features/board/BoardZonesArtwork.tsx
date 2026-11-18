import type { MouseEvent } from 'react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import { polygonPath } from './boardZoneDraft';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import './pcbZones.css';

interface Props { project: Project; view: PcbViewSettings; fill: PcbZoneFill | null; stale?: boolean; scale: number; interactive?: boolean; select?(kind: 'zone' | 'keepout', id: string): void }

/**
 * A region's copper is KiCad's fill; while the regions are out of date (brief 158) their last fill is drawn lighter and
 * hatched, as Altium keeps a pour that needs repouring. A double-click on a region's outline opens its properties.
 */
export function BoardZonesArtwork({ project, view, fill, stale = false, scale, interactive = true, select }: Props) {
  const enabled = pcbConfiguration(project.pcb).copperLayers;
  const visible = enabled.filter((layer) => !view.hiddenLayers.includes(layer) && (!view.singleLayer || layer === view.activeLayer));
  const click = (event: MouseEvent, kind: 'zone' | 'keepout', id: string) => { event.stopPropagation(); select?.(kind, id); };
  const hatch = 1.6 / Math.max(scale, .05) > 1.2 ? 1.6 / scale : 1.2;
  return <g className="pcb-zone-artwork">
    {stale && <defs><pattern id="pcb-zone-stale-hatch" patternUnits="userSpaceOnUse" width={hatch} height={hatch} patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={hatch} stroke="currentColor" strokeWidth={hatch / 6} strokeOpacity={.3} /></pattern></defs>}
    {view.showCopper && (project.pcb.zones ?? []).filter((zone) => visible.includes(zone.layer)).map((zone) => {
      const selected = view.selectedRegion?.kind === 'zone' && view.selectedRegion.id === zone.id;
      const filled = fill?.zones.find((entry) => entry.zoneId === zone.id);
      return <g key={zone.id} data-zone={zone.id} data-zone-state={filled ? stale ? 'stale' : 'current' : 'unfilled'} style={{ color: selected ? 'var(--accent)' : boardLayerColor(zone.layer), opacity: view.focusedNetId && view.focusedNetId !== zone.netId && !selected ? .15 : zone.layer === view.activeLayer ? 1 : .65 }}>
        {filled?.polygons.map((polygon, i) => <path key={i} data-zone-fill={zone.id} d={polygonPath(polygon)} fill="currentColor" fillOpacity={.22} fillRule="evenodd" pointerEvents="none" />)}
        {stale && filled?.polygons.map((polygon, i) => <path key={'h' + i} data-zone-stale={zone.id} d={polygonPath(polygon)} fill="url(#pcb-zone-stale-hatch)" fillRule="evenodd" pointerEvents="none" />)}
        <path className={'pcb-zone-boundary ' + (filled ? 'filled' : 'stale') + (selected ? ' selected' : '')} d={polygonPath(zone.polygon)} fill="none" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={filled ? undefined : `${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(zone.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'zone', zone.id)}><title>{zone.name + ' · ' + boardLayerName(zone.layer) + (filled ? stale ? ' · out of date: rebuild the regions' : ' · native fill current' : ' · not built yet') + ' · double-click for its properties'}</title></path>}
        {(!filled || !filled.polygons.length) && zone.polygon.outer[0] && <text className="pcb-zone-stale-label" x={zone.polygon.outer[0][0]} y={zone.polygon.outer[0][1] - 5 / scale} fontSize={10 / scale} fill="currentColor" pointerEvents="none">{zone.name} · {filled ? 'No copper' : 'Not built yet'}</text>}
      </g>;
    })}
    {(project.pcb.keepouts ?? []).filter((region) => region.layers.some((layer) => visible.includes(layer))).map((region) => {
      const selected = view.selectedRegion?.kind === 'keepout' && view.selectedRegion.id === region.id;
      return <g key={region.id} data-keepout={region.id} className={'pcb-keepout-artwork' + (selected ? ' selected' : '')}>
        <path d={polygonPath(region.polygon)} fill="currentColor" fillOpacity={.055} fillRule="evenodd" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={`${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(region.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'keepout', region.id)}><title>{region.name + ' · Keepout · double-click for its properties'}</title></path>}
      </g>;
    })}
  </g>;
}
