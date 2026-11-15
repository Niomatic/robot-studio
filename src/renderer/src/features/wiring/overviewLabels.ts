import { outward, type WireEnd } from '@core/schematicRouting';
import { expandOverviewBox, overviewBoxesOverlap, overviewSegmentBlocked as segmentBlocked, OVERVIEW_LABEL, type OverviewBox, type OverviewNode, type OverviewPoint } from './overviewGeometry';
import type { SystemBundle } from './schematicBundles';

export function placeOverviewLabel(bundle: SystemBundle, members: OverviewNode[], occupied: OverviewBox[], content: OverviewBox, index: number) {
  const center = { x: members.reduce((sum, node) => sum + node.x, 0) / Math.max(1, members.length), y: members.reduce((sum, node) => sum + node.y, 0) / Math.max(1, members.length) + (bundle.kind === 'ground' ? 90 : bundle.kind === 'power' ? 25 : 75) };
  const boxAt = (x: number, y: number) => ({ x0: x - OVERVIEW_LABEL.width / 2, y0: y - OVERVIEW_LABEL.height / 2, x1: x + OVERVIEW_LABEL.width / 2, y1: y + OVERVIEW_LABEL.height / 2 });
  const docking = (box: OverviewBox): WireEnd & { anchor: OverviewPoint; clearance: OverviewBox } | null => {
    const x = (box.x0 + box.x1) / 2, y = (box.y0 + box.y1) / 2;
    const sides = (['left', 'right', 'top', 'bottom'] as const).slice().sort((a, b) => {
      const da = outward(a), db = outward(b);
      return (db.x - da.x) * (center.x - x) + (db.y - da.y) * (center.y - y);
    });
    for (const side of sides) {
      const direction = outward(side), anchor = { x: side === 'left' ? box.x0 : side === 'right' ? box.x1 : x, y: side === 'top' ? box.y0 : side === 'bottom' ? box.y1 : y };
      const escape = { x: side === 'left' ? content.x0 - 64 : side === 'right' ? content.x1 + 64 : anchor.x, y: side === 'top' ? content.y0 - 64 : side === 'bottom' ? content.y1 + 64 : anchor.y };
      if (!segmentBlocked([anchor, escape], occupied.map((box) => expandOverviewBox(box, 4)))) return { anchor, x: anchor.x + direction.x * 26, y: anchor.y + direction.y * 26, side, clearance: expandOverviewBox({ x0: Math.min(anchor.x, escape.x), y0: Math.min(anchor.y, escape.y), x1: Math.max(anchor.x, escape.x), y1: Math.max(anchor.y, escape.y) }, 8) };
    }
    return null;
  }
  const axes = (axis: 'x' | 'y', half: number) => [...new Set([center[axis], ...occupied.flatMap((box) => [box[axis === 'x' ? 'x0' : 'y0'] - half - 6, box[axis === 'x' ? 'x1' : 'y1'] + half + 6])])].sort((a, b) => Math.abs(a - center[axis]) - Math.abs(b - center[axis])).slice(0, 48);
  let best: { labelBox: OverviewBox; hub: WireEnd & { anchor: OverviewPoint; clearance: OverviewBox }; cost: number } | undefined;
  for (const x of axes('x', OVERVIEW_LABEL.width / 2)) for (const y of axes('y', OVERVIEW_LABEL.height / 2)) {
    const box = boxAt(x, y);
    if (box.y0 < (content.y0 >= 0 ? Math.max(80, content.y0) : content.y0)) continue;
    const outside = Math.max(0, content.x0 - box.x0) + Math.max(0, box.x1 - content.x1) + Math.max(0, box.y1 - content.y1);
    const cost = Math.abs(x - center.x) + Math.abs(y - center.y) + outside * 4;
    if (best && cost >= best.cost || occupied.some((other) => overviewBoxesOverlap(expandOverviewBox(box, 6), other))) continue;
    const hub = docking(box);
    if (hub) best = { labelBox: box, hub, cost };
  }
  if (best) return best;
  const labelBox = boxAt(content.x1 + 110, Math.max(100, content.y0) + index * 90);
  return { labelBox, hub: docking(labelBox) ?? { anchor: { x: labelBox.x1, y: (labelBox.y0 + labelBox.y1) / 2 }, x: labelBox.x1 + 26, y: (labelBox.y0 + labelBox.y1) / 2, side: 'right' as const, clearance: expandOverviewBox(labelBox, 8) }, cost: Infinity };
}

