import type { ModuleLookup, Project } from '@core/types';
import type { ElectricalSystemLink } from './schematicSystem';

export interface SystemBundle {
  id: string;
  kind: 'power' | 'ground' | 'signal';
  nodeIds: string[];
  /** Original global nets and every original endpoint; a bundle is only a visual group. */
  links: ElectricalSystemLink[];
}

/** Complete endpoint sets prevent a multi-node net from being mistaken for separate pairwise links. */
export function buildSystemBundles(project: Project, lookup: ModuleLookup, links: ElectricalSystemLink[]): SystemBundle[] {
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  const bundles = new Map<string, SystemBundle>();
  for (const link of links) {
    const kinds = link.net.nodes.map((node) => {
      const part = parts.get(node.partId);
      return part && lookup(part.moduleId)?.pins?.find((pin) => pin.id === node.pinId)?.kind;
    });
    const kind = kinds.includes('ground') ? 'ground' : kinds.some((kind) => kind === 'power_in' || kind === 'power_out') ? 'power' : 'signal';
    const nodeIds = [...new Set(link.endpoints.map((endpoint) => endpoint.nodeId))].sort();
    const id = `${kind}:${nodeIds.map(encodeURIComponent).join('|')}`;
    const existing = bundles.get(id);
    if (existing) existing.links.push(link);
    else bundles.set(id, { id, kind, nodeIds, links: [link] });
  }
  return [...bundles.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
