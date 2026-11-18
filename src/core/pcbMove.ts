import { movePcbGraphic } from './pcbGraphics';
import type { PcbPolygon } from './pcbZones';
import type { Pcb, Vec2 } from './types';

/**
 * Everything on a board moved by one offset, as one piece (brief 161): its parts, copper, holes, regions and their last
 * fill, silkscreen, mask and drawing, cutouts and rule areas. Nothing moves on the board itself — only where the board's
 * origin is. Used when the outline is drawn so that its box no longer starts at that origin. Mutates `pcb`.
 */
export function movePcbContents(pcb: Pcb, [dx, dy]: Vec2): void {
  if (!dx && !dy) return;
  const at = ([x, y]: Vec2): Vec2 => [+(x + dx).toFixed(4), +(y + dy).toFixed(4)];
  const ring = (points: Vec2[]) => points.map(at);
  const polygon = (shape: PcbPolygon): PcbPolygon => ({ outer: ring(shape.outer), holes: shape.holes.map(ring) });
  for (const placement of Object.values(pcb.placements)) [placement.x, placement.y] = at([placement.x, placement.y]);
  for (const trace of pcb.traces) trace.points = ring(trace.points);
  for (const via of pcb.vias) via.at = at(via.at);
  for (const hole of pcb.holes ?? []) hole.at = at(hole.at);
  for (const zone of pcb.zones ?? []) zone.polygon = polygon(zone.polygon);
  for (const keepout of pcb.keepouts ?? []) keepout.polygon = polygon(keepout.polygon);
  if (pcb.zoneFill) {
    for (const zone of pcb.zoneFill.zones) zone.polygons = zone.polygons.map(polygon);
    for (const drop of pcb.zoneFill.teardrops ?? []) drop.polygons = drop.polygons.map(polygon);
  }
  if (pcb.graphics) pcb.graphics = pcb.graphics.map((graphic) => movePcbGraphic(graphic, [dx, dy]));
  for (const cutout of pcb.outline?.cutouts ?? []) {
    if (cutout.kind === 'polygon') cutout.points = ring(cutout.points);
    else cutout.at = at(cutout.at);
  }
  for (const rule of pcb.scopedRules ?? []) if (rule.scope.kind === 'area') rule.scope.polygon = ring(rule.scope.polygon);
}
