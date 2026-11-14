import { boardSheets } from '@core/schematicSheets';
import { schematicOverviewPositions, type OverviewPosition } from '@core/schematicOverview';
import type { Project } from '@core/types';
import { overviewLayout, type OverviewBox } from './overviewLayout';
import type { electricalSystem } from './schematicSystem';

/** Saved positions and a local preview decorate the canonical electrical system, never its parts. */
export function overviewViewNodes(project: Project, system: ReturnType<typeof electricalSystem>, preview: { key: string; point: OverviewPosition } | null) {
  const stored = schematicOverviewPositions(project);
  const detailed = system.nodes.map((node) => {
    const pages = node.kind === 'board' ? boardSheets(project, node.boardId).length : 0;
    const shared = system.links.filter((link) => link.endpoints.some((endpoint) => endpoint.nodeId === node.id)).length;
    const detail = node.kind === 'board' ? `${pages} sheet${pages === 1 ? '' : 's'} · ${node.parts.length} component${node.parts.length === 1 ? '' : 's'}` : node.kind === 'modules' ? `${node.external} external · ${node.parts.length - node.external} mounted on boards` : `${shared} shared net${shared === 1 ? '' : 's'}`;
    return { ...node, detail };
  });
  return overviewLayout(detailed).nodes.map((node) => ({ ...node, ...stored[node.id], ...(preview?.key === node.id ? preview.point : {}) }));
}

export function frameOverview(box: OverviewBox, viewport: { width: number; height: number }) {
  const width = Math.max(1, box.x1 - box.x0), height = Math.max(1, box.y1 - box.y0);
  const availableWidth = Math.max(1, viewport.width - 285), availableHeight = Math.max(1, viewport.height - 182);
  const k = Math.max(0.001, Math.min(1.05, availableWidth / width, availableHeight / height));
  return { k, x: 260 + Math.max(0, (availableWidth - width * k) / 2) - box.x0 * k, y: 104 + Math.max(0, (availableHeight - height * k) / 2) - box.y0 * k };
}
