import { pcbConfiguration } from '@core/pcbConfiguration';
import { pointInPcbPolygon } from '@core/pcbZoneGeometry';
import type { PcbViewSettings } from '@core/pcbView';
import type { Project, Vec2 } from '@core/types';

export type RegionRef = { kind: 'zone' | 'keepout'; id: string };

/**
 * The regions under a point of the board, in the order a click takes them (brief 159): pours on the layer being worked on
 * first (the higher priority first), then keepouts, then pours on other shown layers. A region is picked by its area, as in
 * Altium — not only by its outline — wherever no track, pad or part is in the way.
 */
export function regionsAt(project: Project, view: PcbViewSettings, at: Vec2): RegionRef[] {
  const enabled = pcbConfiguration(project.pcb).copperLayers;
  const shown = enabled.filter((layer) => !view.hiddenLayers.includes(layer) && (!view.singleLayer || layer === view.currentLayer));
  const zones = view.showCopper ? (project.pcb.zones ?? []).filter((zone) => shown.includes(zone.layer) && pointInPcbPolygon(at, zone.polygon)) : [];
  const keepouts = (project.pcb.keepouts ?? []).filter((keepout) => keepout.layers.some((layer) => shown.includes(layer)) && pointInPcbPolygon(at, keepout.polygon));
  const byPriority = (a: { priority: number }, b: { priority: number }) => b.priority - a.priority;
  return [
    ...zones.filter((zone) => zone.layer === view.activeLayer).sort(byPriority).map((zone) => ({ kind: 'zone' as const, id: zone.id })),
    ...keepouts.map((keepout) => ({ kind: 'keepout' as const, id: keepout.id })),
    ...zones.filter((zone) => zone.layer !== view.activeLayer).sort(byPriority).map((zone) => ({ kind: 'zone' as const, id: zone.id })),
  ];
}

/** The region a click at a point picks: the first under it, or — clicking again on the one picked — the next one beneath. */
export function regionAt(project: Project, view: PcbViewSettings, at: Vec2, cycle = false): RegionRef | null {
  const under = regionsAt(project, view, at);
  if (!under.length) return null;
  const picked = view.selectedRegion, index = picked ? under.findIndex((item) => item.kind === picked.kind && item.id === picked.id) : -1;
  return cycle && index >= 0 ? under[(index + 1) % under.length] : under[0];
}
