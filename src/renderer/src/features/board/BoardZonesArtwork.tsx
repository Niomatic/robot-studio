import type { MouseEvent } from 'react';
import type { PcbPolygon } from '@core/pcbZones';
import type { Vec2 } from '@core/types';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { poleOf } from '@core/pcbZoneLabels';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import { polygonPath } from './boardZoneDraft';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { focusLayerOf, muted, otherClass } from './layers/layerView';
import './pcbZones.css';

interface Props { project: Project; view: PcbViewSettings; fill: PcbZoneFill | null; stale?: boolean; hovered?: { kind: 'zone' | 'keepout'; id: string } | null; scale: number; interactive?: boolean; select?(kind: 'zone' | 'keepout', id: string): void }

/**
 * A region's copper is KiCad's fill; while the regions are out of date (brief 158) their last fill is drawn lighter and
 * hatched, as Altium keeps a pour that needs repouring. A double-click on a region's outline opens its properties.
 */
export function BoardZonesArtwork({ project, view, fill, stale = false, hovered = null, scale, interactive = true, select }: Props) {
  const enabled = pcbConfiguration(project.pcb).copperLayers;
  // Single layer mode (brief 163): regions of other layers are drawn grey and cannot be picked.
  const single = focusLayerOf(view), fade = otherClass(view), visible = enabled.filter((layer) => !view.hiddenLayers.includes(layer));
  const click = (event: MouseEvent, kind: 'zone' | 'keepout', id: string) => { event.stopPropagation(); select?.(kind, id); };
  const hatch = 1.6 / Math.max(scale, .05) > 1.2 ? 1.6 / scale : 1.2;
  return <g className="pcb-zone-artwork">
    {stale && <defs><pattern id="pcb-zone-stale-hatch" patternUnits="userSpaceOnUse" width={hatch} height={hatch} patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={hatch} stroke="currentColor" strokeWidth={hatch / 6} strokeOpacity={.3} /></pattern></defs>}
    {view.showCopper && (project.pcb.zones ?? []).filter((zone) => visible.includes(zone.layer)).map((zone) => {
      const selected = view.selectedRegion?.kind === 'zone' && view.selectedRegion.id === zone.id, hover = !selected && hovered?.kind === 'zone' && hovered.id === zone.id;
      const filled = fill?.zones.find((entry) => entry.zoneId === zone.id);
      return <g key={zone.id} className={muted(single, zone.layer) ? fade : undefined} data-zone={zone.id} data-zone-state={filled ? stale ? 'stale' : 'current' : 'unfilled'} style={{ color: selected ? 'var(--accent)' : boardLayerColor(zone.layer), opacity: view.focusedNetId && view.focusedNetId !== zone.netId && !selected ? .15 : zone.layer === view.activeLayer ? 1 : .65 }}>
        {filled?.polygons.map((polygon, i) => <path key={i} data-zone-fill={zone.id} data-net-id={zone.netId} d={polygonPath(polygon)} fill="currentColor" fillOpacity={.22} fillRule="evenodd" pointerEvents="none" />)}
        {filled && zone.layer === view.activeLayer && <ZoneNetName polygons={filled.polygons} netId={zone.netId} name={project.nets.find((net) => net.id === zone.netId)?.name} scale={scale} />}
        {stale && filled?.polygons.map((polygon, i) => <path key={'h' + i} data-zone-stale={zone.id} d={polygonPath(polygon)} fill="url(#pcb-zone-stale-hatch)" fillRule="evenodd" pointerEvents="none" />)}
        <path className={'pcb-zone-boundary ' + (filled ? 'filled' : 'stale') + (selected ? ' selected' : '')} d={polygonPath(zone.polygon)} fill="none" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={filled ? undefined : `${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(zone.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'zone', zone.id)}><title>{zone.name + ' · ' + boardLayerName(zone.layer) + (filled ? stale ? ' · out of date: rebuild the regions' : ' · native fill current' : ' · not built yet') + ' · double-click for its properties'}</title></path>}
        <RegionMark polygon={zone.polygon} selected={selected} hover={hover} scale={scale} label={`${zone.name} · ${project.nets.find((net) => net.id === zone.netId)?.name ?? zone.netId} · ${boardLayerName(zone.layer)}`} />
        {(!filled || !filled.polygons.length) && zone.polygon.outer[0] && <text className="pcb-zone-stale-label" x={zone.polygon.outer[0][0]} y={zone.polygon.outer[0][1] - 5 / scale} fontSize={10 / scale} fill="currentColor" pointerEvents="none">{zone.name} · {filled ? 'No copper' : 'Not built yet'}</text>}
      </g>;
    })}
    {(project.pcb.keepouts ?? []).filter((region) => region.layers.some((layer) => visible.includes(layer))).map((region) => {
      const selected = view.selectedRegion?.kind === 'keepout' && view.selectedRegion.id === region.id, hover = !selected && hovered?.kind === 'keepout' && hovered.id === region.id;
      return <g key={region.id} data-keepout={region.id} className={'pcb-keepout-artwork' + (selected ? ' selected' : '') + (single && !region.layers.includes(single as never) ? ' ' + fade : '')}>
        <path d={polygonPath(region.polygon)} fill="currentColor" fillOpacity={.055} fillRule="evenodd" stroke="currentColor" strokeWidth={(selected ? 1.7 : 1) / scale} strokeDasharray={`${5 / scale} ${3 / scale}`} pointerEvents="none" />
        {interactive && <path d={polygonPath(region.polygon)} fill="none" stroke="transparent" strokeWidth={8 / scale} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, 'keepout', region.id)}><title>{region.name + ' · Keepout · double-click for its properties'}</title></path>}
        <RegionMark polygon={region.polygon} selected={selected} hover={hover} scale={scale} label={`${region.name} · Keepout`} />
      </g>;
    })}
  </g>;
}

/** Each island's emptiest point, worked out once per fill: its polygons are kept as they are until the regions are rebuilt. */
const poles = new WeakMap<PcbPolygon, ReturnType<typeof poleOf>>();
const pole = (polygon: PcbPolygon) => { if (!poles.has(polygon)) poles.set(polygon, poleOf(polygon)); return poles.get(polygon)!; };

/**
 * The net a region carries, written quietly in its copper (brief 168): faint, in the layer's colour, once in each island at
 * the point farthest from its edges — never over the pads and tracks it clears —, and only where the name fits at this zoom.
 * Drawn for the layer being worked on, so a pour on each side does not write its name twice.
 */
function ZoneNetName({ polygons, netId, name, scale }: { polygons: PcbPolygon[]; netId: string; name?: string; scale: number }) {
  if (!name) return null;
  const size = 11 / scale, half = name.length * .42 * size + 6 / scale;
  return <>{polygons.map((polygon, i) => {
    const place = pole(polygon);
    return place && place.radius >= half && place.radius >= size ? <text key={i} className="pcb-zone-net" data-zone-net={name} data-net-label data-net-id={netId} x={place.at[0]} y={place.at[1]} fontSize={size} fill="currentColor">{name}</text> : null;
  })}</>;
}

/**
 * What shows a region is the one under the pointer or the one picked (brief 159): its area tinted and its outline drawn in
 * the accent, its corners when it is picked, and its name, net and layer on a tag at its top corner.
 */
function RegionMark({ polygon, selected, hover, scale, label }: { polygon: PcbPolygon; selected: boolean; hover: boolean; scale: number; label: string }) {
  if (!selected && !hover) return null;
  const top = polygon.outer.reduce<Vec2>((best, point) => point[1] < best[1] - 1e-6 || Math.abs(point[1] - best[1]) < 1e-6 && point[0] < best[0] ? point : best, polygon.outer[0]);
  return <g className="pcb-region-mark" pointerEvents="none">
    <path d={polygonPath(polygon)} fill="var(--accent)" fillOpacity={selected ? .09 : .05} fillRule="evenodd" stroke="var(--accent)" strokeWidth={(selected ? 2.4 : 1.6) / scale} strokeDasharray={selected ? undefined : `${6 / scale} ${4 / scale}`} />
    {selected && [...polygon.outer, ...polygon.holes.flat()].map(([x, y], i) => <rect key={i} x={x - 3.5 / scale} y={y - 3.5 / scale} width={7 / scale} height={7 / scale} fill="var(--bg-1)" stroke="var(--accent)" strokeWidth={1.4 / scale} />)}
    <g transform={`translate(${top[0]},${top[1]}) scale(${1 / scale})`}><rect className="pcb-region-tag" x={6} y={6} width={label.length * 6.1 + 14} height={19} rx={4} /><text className="pcb-region-tag-text" x={13} y={19}>{label}</text></g>
  </g>;
}
