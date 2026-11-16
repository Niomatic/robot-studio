import { PCB_ZONE_DEFAULTS, type PcbKeepout, type PcbPolygon, type PcbZone } from '@core/pcbZones';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { Project, Vec2 } from '@core/types';

export type BoardRegion = { kind: 'zone'; value: PcbZone } | { kind: 'keepout'; value: PcbKeepout };
export interface BoardRegionDraft { region: BoardRegion; expected: PcbZone | PcbKeepout | null; mode: 'draw' | 'properties' | 'vertices' | 'hole'; ring: number | null }
export const polygonRings = (polygon: PcbPolygon): Vec2[][] => [polygon.outer, ...polygon.holes];
export const polygonPath = (polygon: PcbPolygon): string => polygonRings(polygon).filter((ring) => ring.length).map((ring) => 'M' + ring.map((point) => point.join(',')).join('L') + 'Z').join(' ');
export function withRing(polygon: PcbPolygon, index: number, points: Vec2[]): PcbPolygon {
  return index === 0 ? { ...polygon, outer: points } : { ...polygon, holes: polygon.holes.map((ring, i) => i === index - 1 ? points : ring) };
}
export function regionById(project: Project, selected: PcbViewSettings['selectedRegion']): BoardRegion | null {
  if (!selected) return null;
  if (selected.kind === 'zone') { const value = project.pcb.zones?.find((region) => region.id === selected.id); return value ? { kind: 'zone', value } : null; }
  const value = project.pcb.keepouts?.find((region) => region.id === selected.id);
  return value ? { kind: 'keepout', value } : null;
}
export function newBoardRegion(project: Project, view: PcbViewSettings, kind: 'pour' | 'keepout'): BoardRegion {
  const existing = new Set([...(project.pcb.zones ?? []), ...(project.pcb.keepouts ?? [])].map((region) => region.id)), prefix = kind === 'pour' ? 'ZONE' : 'KO';
  let index = 1; while (existing.has(prefix + index)) index++;
  const polygon: PcbPolygon = { outer: [], holes: [] };
  if (kind === 'keepout') return { kind: 'keepout', value: { id: prefix + index, name: 'Keepout ' + index, layers: pcbConfiguration(project.pcb).copperLayers, polygon, tracks: true, vias: true, pads: true, pours: true } };
  const net = project.nets.find((net) => net.id === view.focusedNetId) ?? project.nets[0];
  if (!net) throw new Error('Connect a net on this board before drawing a copper pour.');
  return { kind: 'zone', value: { ...PCB_ZONE_DEFAULTS, id: prefix + index, name: net.name + ' plane', netId: net.id, layer: view.activeLayer, polygon, clearance: pcbConfiguration(project.pcb).rules.clearance } };
}
