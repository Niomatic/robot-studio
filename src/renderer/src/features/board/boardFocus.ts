import { padPosition, pcbPads } from '@core/pcb';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleLookup, Project, Vec2 } from '@core/types';

export type BoardFocus = { kind: 'part' | 'net' | 'copper' | 'region'; id: string } | { kind: 'box'; id: string; box: [number, number, number, number] };

/** Physical board coordinates only; logical terminals without a carrier pad have no location. */
export function boardFocusBounds(project: Project, lookup: ModuleLookup, target: BoardFocus) {
  const points: Vec2[] = [];
  const add = ([x, y]: Vec2, radius = 0) => { points.push([x - radius, y - radius], [x + radius, y + radius]); };
  // A place on the board: a violation of the rule check and what it names (brief 158).
  if (target.kind === 'box') return { x0: target.box[0] - 3, y0: target.box[1] - 3, x1: target.box[2] + 3, y1: target.box[3] + 3 };
  if (target.kind === 'region') for (const point of [...(project.pcb.zones ?? []), ...(project.pcb.keepouts ?? [])].find((region) => region.id === target.id)?.polygon.outer ?? []) add(point);
  if (target.kind === 'part') {
    const part = project.parts.find((part) => part.id === target.id), at = project.pcb.placements[target.id];
    const def = part && lookup(part.moduleId);
    if (def && at) for (const point of resolvedFootprint(def).courtyard) add(padPosition(at, point));
  }
  if (target.kind === 'net' || target.kind === 'part') for (const pad of pcbPads(project, lookup)) {
    if (target.kind === 'net' ? pad.netId === target.id : pad.partId === target.id) add([pad.x, pad.y], Math.max(...pad.size) / 2);
  }
  if (target.kind === 'net' || target.kind === 'copper') {
    for (const track of project.pcb.traces) if (target.kind === 'net' ? track.netId === target.id : track.id === target.id) for (const point of track.points) add(point, track.width / 2);
    for (const via of project.pcb.vias) if (target.kind === 'net' ? via.netId === target.id : via.id === target.id) add(via.at, via.diameter / 2);
  }
  if (!points.length) return null;
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1]);
  return { x0: Math.min(...xs) - 5, y0: Math.min(...ys) - 5, x1: Math.max(...xs) + 5, y1: Math.max(...ys) + 5 };
}
