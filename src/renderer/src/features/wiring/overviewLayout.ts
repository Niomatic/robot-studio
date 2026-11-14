import type { ElectricalSystemNode } from './schematicSystem';
import { overviewGeometry, type OverviewNode } from './overviewGeometry';
export * from './overviewGeometry';
export { overviewRoute, overviewRoutes } from './overviewRouting';

/** Layout is a view only: board count expands the drawing without moving project parts. */
export function overviewLayout(nodes: ElectricalSystemNode[]) {
  const boards = nodes.filter((node) => node.kind === 'board');
  const extraRows = Math.ceil(Math.max(0, boards.length - 1) / 2);
  const placed = nodes.map((node): OverviewNode => {
      const boardIndex = boards.indexOf(node);
      const extra = boardIndex > 0;
      return { ...node, compact: extra,
        x: node.kind === 'board' ? extra ? (boardIndex % 2 ? 125 : 850) : 490 : node.kind === 'batteries' ? 150 : node.kind === 'actuators' ? 850 : 490,
        y: node.kind === 'board' ? extra ? 455 + Math.floor((boardIndex - 1) / 2) * 260 : 208 : node.kind === 'modules' ? 455 : 210,
      };
    });
  const lower = (node: OverviewNode) => node.compact || node.kind === 'modules';
  const occupied = placed.filter((node) => !lower(node)).map((node) => overviewGeometry(node).bounds);
  for (const node of placed.filter(lower).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const bounds = overviewGeometry(node).bounds, top = bounds.y0 - node.y;
    for (const other of occupied) if (bounds.x0 < other.x1 && bounds.x1 > other.x0) node.y = Math.max(node.y, other.y1 + 48 - top);
    occupied.push(overviewGeometry(node).bounds);
  }
  return { width: 1000, height: Math.max(620 + Math.max(0, extraRows - 1) * 260, ...occupied.map((box) => Math.ceil(box.y1 + 24))), nodes: placed };
}

