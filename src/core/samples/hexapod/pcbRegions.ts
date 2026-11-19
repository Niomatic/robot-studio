import type { Command } from '../../commands';
import { pcbPads } from '../../pcb';
import { PCB_ZONE_DEFAULTS, type PcbKeepout, type PcbZone } from '../../pcbZones';
import type { ModuleLookup, Project, Vec2 } from '../../types';
import { h1Teardrops } from './pcbFinishing';

/** Copper follows real carrier nets; washer clearances reserve its actual mounting sites. */
export function h1PcbRegions(project: Project, lookup: ModuleLookup): { zones: PcbZone[]; keepouts: PcbKeepout[] } {
  const { width, height } = project.pcb;
  const net = (name: string) => {
    const found = project.nets.filter((net) => net.name === name);
    if (found.length !== 1) throw new Error(`H1 copper needs exactly one ${name} net.`);
    return found[0].id;
  };
  const rectangle = (x0: number, y0: number, x1: number, y1: number) => ({ outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Vec2[], holes: [] });
  const ground = net('GND'), power = net('+3V3');
  const pad = pcbPads(project, lookup).find((pad) => pad.partId === 'U1' && pad.netId === power);
  if (!pad) throw new Error('The H1 controller 3V3 contact is missing.');
  // Dense existing routes leave starved thermals at two contacts; solid pours retain their real connections.
  const defaults = { ...PCB_ZONE_DEFAULTS, connection: 'solid' as const, clearance: .25, minThickness: .25, thermalGap: .3, thermalSpokeWidth: .4 };
  // Ground on both sides, tied together by stitching (pcbFinishing.ts); the local 3V3 copper wins on top.
  const zones: PcbZone[] = [
    { ...defaults, id: 'ZGND', name: 'Ground plane', netId: ground, layer: 'bottom', polygon: rectangle(1, 1, width - 1, height - 1) },
    { ...defaults, id: 'Z3V3', name: 'Controller 3V3 copper', netId: power, layer: 'top', priority: 1, polygon: rectangle(Math.max(1, pad.x - 4), Math.max(1, pad.y - 5), Math.min(width - 1, pad.x + 9), Math.min(height - 1, pad.y + 5)) },
    { ...defaults, id: 'ZGNDT', name: 'Top ground pour', netId: ground, layer: 'top', polygon: rectangle(1, 1, width - 1, height - 1) },
  ];
  const keepouts: PcbKeepout[] = (project.pcb.holes ?? []).filter((hole) => hole.id.startsWith('CHASSIS')).map((hole) => ({
    id: `KO_${hole.id}`, name: `${hole.id} mounting clearance`, layers: ['top', 'bottom'],
    polygon: { outer: Array.from({ length: 16 }, (_, i) => [+(hole.at[0] + 3.6 * Math.cos(i * Math.PI / 8)).toFixed(6), +(hole.at[1] + 3.6 * Math.sin(i * Math.PI / 8)).toFixed(6)] as Vec2), holes: [] },
    tracks: false, vias: false, pads: false, pours: true,
  }));
  return { zones, keepouts };
}

export function buildH1PcbRegions(run: (command: Command) => unknown, project: Project, lookup: ModuleLookup): void {
  const regions = h1PcbRegions(project, lookup);
  for (const zone of regions.zones) run({ type: 'pcb.zone.set', zone });
  for (const keepout of regions.keepouts) run({ type: 'pcb.keepout.set', keepout });
  run({ type: 'pcb.teardrops.set', teardrops: h1Teardrops() });
  // Its components are free to move (brief 184): a position is locked by the person, one component at a time or all at once.
}
