import type { SymbolSide } from '@core/symbols';
import type { ElectricalSystemNode } from './schematicSystem';

export interface OverviewNode extends ElectricalSystemNode { x: number; y: number; compact?: boolean; detail?: string }
export interface OverviewPoint { x: number; y: number }
export interface OverviewBox { x0: number; y0: number; x1: number; y1: number }
export interface OverviewPort extends OverviewPoint { nodeId: string; side: SymbolSide; anchor: OverviewPoint }
export interface OverviewRoute {
  paths: string[];
  leaders: string[];
  ports: OverviewPort[];
  junctions: OverviewPoint[];
  /** Compatibility for the previous renderer until its batch-routing consumer is integrated. */
  junction?: OverviewPoint;
  label: OverviewPoint;
  labelAnchor?: OverviewPoint;
  labelDock?: { anchor: OverviewPoint; side: SymbolSide };
  labelBox: OverviewBox;
  bounds: OverviewBox;
  status: 'routed' | 'blocked' | 'incomplete';
  reason?: string;
}

export const OVERVIEW_LABEL = { width: 158, height: 44 };
/** Fixed world-space lane headings and underlines drawn by the overview canvas. */
export const OVERVIEW_ZONE_BOUNDS: OverviewBox[] = [150, 490, 850].map((x) => ({ x0: x - 82, y0: 28, x1: x + 82, y1: 66 }));
export const expandOverviewBox = (box: OverviewBox, by: number): OverviewBox => ({ x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by });
export const overviewBoxesOverlap = (a: OverviewBox, b: OverviewBox): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
export const overviewSegmentBlocked = ([a, b]: [OverviewPoint, OverviewPoint], boxes: OverviewBox[]): boolean => boxes.some((box) => a.x === b.x
  ? a.x > box.x0 && a.x < box.x1 && Math.min(Math.max(a.y, b.y), box.y1) > Math.max(Math.min(a.y, b.y), box.y0)
  : a.y > box.y0 && a.y < box.y1 && Math.min(Math.max(a.x, b.x), box.x1) > Math.max(Math.min(a.x, b.x), box.x0));
export const unionOverviewBoxes = (boxes: OverviewBox[]): OverviewBox => boxes.length ? ({ x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)), x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1)) }) : { x0: 0, y0: 0, x1: 0, y1: 0 };

function wrap(text: string, columns: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const pieces = word.match(new RegExp(`.{1,${columns}}`, 'gu')) ?? [];
    for (const piece of pieces) {
      const last = lines.length - 1;
      if (last >= 0 && lines[last].length + piece.length + 1 <= columns) lines[last] += ` ${piece}`;
      else lines.push(piece);
    }
  }
  return lines;
}

/** Renderer and router share the full square photo, halo, controls and every caption line. */
export function overviewGeometry(node: OverviewNode) {
  const size = node.compact ? 150 : node.kind === 'board' ? 205 : node.kind === 'modules' ? 135 : 175;
  const noun = node.parts.length === 1 ? node.kind === 'batteries' ? 'battery' : node.kind === 'actuators' ? 'actuator' : 'module' : node.name.toLowerCase();
  const title = node.kind === 'board' ? node.name : `${node.parts.length} ${noun}`;
  const eyebrow = node.kind === 'board' ? `CONTROL BOARD / ${node.boardId}` : node.kind === 'actuators' ? 'MOTION' : node.kind === 'batteries' ? 'BATTERIES' : 'SUPPORT MODULES';
  const nameLines = wrap(title, node.compact ? 24 : 30), detailLines = wrap(node.detail ?? '', 34);
  const eyebrowY = -size / 2 - 14, nameY = size / 2 + 26, detailY = nameY + nameLines.length * 21;
  const avatar = { x0: node.x - Math.max(size * 0.57, size / 2), y0: node.y - size / 2, x1: node.x + Math.max(size * 0.57, size / 2 + 13), y1: node.y + Math.max(size / 2, 16 + size * 0.37, size / 2 + 3) };
  const textBox = (lines: string[], y: number, advance: number, lineHeight: number, fontHeight: number): OverviewBox => {
    const width = Math.max(0, ...lines.map((line) => [...line].length * advance));
    return { x0: node.x - width / 2 - 4, y0: node.y + y - fontHeight, x1: node.x + width / 2 + 4, y1: node.y + y + Math.max(0, lines.length - 1) * lineHeight + 5 };
  };
  const captions = [textBox(nameLines, nameY, 9.5, 21, 19)];
  if (detailLines.length) captions.push(textBox(detailLines, detailY, 7.5, 18, 15));
  const emptyY = detailY + Math.max(1, detailLines.length) * 18 + 4;
  if (!node.parts.length) captions.push(textBox(['No devices yet'], emptyY, 7.5, 18, 15));
  captions.push(textBox([eyebrow], eyebrowY, 6.8, 12, 11));
  const detailReserve = !node.detail ? { x0: node.x - 4, y0: node.y + detailY - 15, x1: node.x + 4, y1: node.y + detailY + 5 } : null;
  return { size, title, eyebrow, nameLines, detailLines, eyebrowY, nameY, detailY, emptyY, avatar, captions, bounds: unionOverviewBoxes([avatar, ...captions, ...(detailReserve ? [detailReserve] : [])]) };
}

export const overviewBounds = (nodes: OverviewNode[], routes: OverviewRoute[] = []): OverviewBox => unionOverviewBoxes([...OVERVIEW_ZONE_BOUNDS, ...nodes.map((node) => overviewGeometry(node).bounds), ...routes.map((route) => route.bounds)]);
