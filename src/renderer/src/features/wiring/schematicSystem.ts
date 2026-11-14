import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole, partsForElectricalRole } from '@core/electricalRole';
import type { ModuleLookup, Net, PartInstance, PinRef, Project } from '@core/types';

export interface ElectricalSystemNode {
  id: string;
  kind: 'board' | 'actuators' | 'batteries' | 'modules';
  name: string;
  boardId?: string;
  parts: PartInstance[];
  external: number;
}
export interface ElectricalSystemLink { net: Net; endpoints: { nodeId: string; pins: PinRef[] }[] }

/** Mounted modules are cross-listed in the inventory, but each pin has only one system endpoint. */
export function electricalSystem(project: Project, lookup: ModuleLookup): { nodes: ElectricalSystemNode[]; links: ElectricalSystemLink[]; loose: PartInstance[] } {
  const roles = new Map(project.parts.map((part) => [part.id, electricalRole(lookup(part.moduleId))]));
  const nodes: ElectricalSystemNode[] = projectBoards(project).map((board) => ({ id: `board:${board.id}`, kind: 'board', name: board.name, boardId: board.id, external: 0, parts: project.parts.filter((part) => boardOfPart(project, part.id) === board.id && ['component', 'module'].includes(roles.get(part.id) ?? '')) }));
  for (const [kind, role, name] of [['actuators', 'actuator', 'Actuators'], ['batteries', 'battery', 'Batteries'], ['modules', 'module', 'Modules']] as const) {
    const parts = partsForElectricalRole(project, lookup, role);
    nodes.push({ id: kind, kind, name, parts, external: parts.filter((part) => boardOfPart(project, part.id) === null).length });
  }
  const endpointOf = (partId: string): string | null => {
    const role = roles.get(partId);
    if (role === 'actuator') return 'actuators';
    if (role === 'battery') return 'batteries';
    const board = boardOfPart(project, partId);
    return board ? `board:${board}` : role === 'module' ? 'modules' : null;
  };
  const links = project.nets.flatMap((net) => {
    const endpoints = new Map<string, PinRef[]>();
    for (const pin of net.nodes) {
      const nodeId = endpointOf(pin.partId);
      if (!nodeId) continue;
      endpoints.set(nodeId, [...(endpoints.get(nodeId) ?? []), pin]);
    }
    return endpoints.size > 1 ? [{ net, endpoints: [...endpoints].map(([nodeId, pins]) => ({ nodeId, pins })) }] : [];
  });
  const loose = project.parts.filter((part) => roles.get(part.id) === 'component' && boardOfPart(project, part.id) === null);
  return { nodes, links, loose };
}
