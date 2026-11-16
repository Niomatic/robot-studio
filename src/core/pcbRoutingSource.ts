import { pcbPads, type PcbPad } from './pcb';
import { resolvedFootprint } from './pcbFootprint';
import { pcbPhysicalConfiguration } from './pcbConfiguration';
import type { ModuleLookup, Project } from './types';

export type PcbRoutingPad = Pick<PcbPad, 'key' | 'partId' | 'pinId' | 'x' | 'y' | 'size' | 'drill' | 'shape' | 'rotation'>;
export const orderedRoutingPads = (pads: PcbRoutingPad[]) => [...pads].sort((a, b) => a.key.localeCompare(b.key)).map((pad) => [pad.key, pad.pinId, pad.x, pad.y, pad.size, pad.drill, pad.shape, pad.rotation]);
/** Ignore other new copper and physical robot poses; protect pads, rules, holes and net membership. */
export function pcbRoutingSource(project: Project, lookup: ModuleLookup, netId: string): string {
  const net = project.nets.find((net) => net.id === netId);
  if (!net) throw new Error('The routed net no longer exists.');
  const nodes = net.nodes.map((node) => `${node.partId}.${node.pinId}`).sort();
  const interfaces = Object.keys(project.pcb.placements).sort().map((id) => {
    const part = project.parts.find((part) => part.id === id), def = part && lookup(part.moduleId);
    return [id, def ? resolvedFootprint(def) : null];
  });
  return JSON.stringify([project.pcb.width, project.pcb.height, pcbPhysicalConfiguration(project.pcb), orderedRoutingPads(pcbPads(project, lookup)), interfaces, nodes, project.pcb.zones ?? [], project.pcb.keepouts ?? []]);
}
