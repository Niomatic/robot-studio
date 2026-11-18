import type { PcbPad } from '@core/pcb';
import type { Project, Vec2 } from '@core/types';

/**
 * The measure tool (brief 159), as Altium's Measure Distance: two points of the board, each caught on the centre of a pad,
 * a via or a mounting hole near it, and what lies between them. Pure, so it is tested alone.
 */

export interface MeasurePoint { at: Vec2; on?: string }

/** The point a click measures from: the centre of the nearest pad, via or hole within reach, a corner of the board, else the point itself. */
export function measurePoint(project: Project, pads: PcbPad[], holes: { id: string; at: Vec2; diameter: number }[], at: Vec2, reach: number): MeasurePoint {
  let best: MeasurePoint = { at }, least = reach;
  const consider = (centre: Vec2, size: number, name: string) => {
    const d = Math.hypot(centre[0] - at[0], centre[1] - at[1]);
    if (d <= Math.max(least, size / 2) && d < least + size / 2) { least = d; best = { at: centre, on: name }; }
  };
  for (const pad of pads) consider([pad.x, pad.y], Math.max(...pad.size), `${pad.partId}.${pad.number}`);
  for (const via of project.pcb.vias) consider(via.at, via.diameter, via.id);
  for (const hole of holes) consider(hole.at, hole.diameter, hole.id);
  const { width, height } = project.pcb;
  for (const corner of [[0, 0], [width, 0], [width, height], [0, height]] as Vec2[]) consider(corner, 0, 'board corner');
  return best;
}

/** The distance between two points, along each axis, and the angle from the first to the second (counter-clockwise, +Y down). */
export function measure(a: Vec2, b: Vec2): { distance: number; dx: number; dy: number; angle: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return { distance: Math.hypot(dx, dy), dx, dy, angle: (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360 };
}
