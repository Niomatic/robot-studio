import { placedBox } from '@core/pcbAlign';
import type { ModuleLookup, Project, Vec2 } from '@core/types';

/**
 * The components a box drawn on the board selects (brief 159), as on the schematic and in Altium: drawn left to right it
 * takes what lies wholly inside, right to left whatever it touches. Pure, so it is tested alone.
 */
export function partsInBox(project: Project, lookup: ModuleLookup, from: Vec2, to: Vec2): string[] {
  const x0 = Math.min(from[0], to[0]), x1 = Math.max(from[0], to[0]), y0 = Math.min(from[1], to[1]), y1 = Math.max(from[1], to[1]), touching = to[0] < from[0];
  return Object.keys(project.pcb.placements).filter((id) => {
    const box = placedBox(project, lookup, id);
    if (!box) return false;
    return touching ? box[0] <= x1 && box[2] >= x0 && box[1] <= y1 && box[3] >= y0 : box[0] >= x0 && box[2] <= x1 && box[1] >= y0 && box[3] <= y1;
  });
}
