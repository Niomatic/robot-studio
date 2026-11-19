import type { PcbDrcViolation } from '@core/pcbDrc';
import type { PcbPad } from '@core/pcb';
import { closestOnSegment as closest, violationCopper } from '@core/pcbDrcCopper';
import type { Project, Vec2 } from '@core/types';

/** Where a violation is framed and marked on the board (brief 158); which copper it names is the core's (pcbDrcCopper). Pure. */

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The box a violation's items and their copper lie in: what the view is framed to when it is picked. */
export function violationBox(project: Project, pads: PcbPad[], violation: PcbDrcViolation, copper = violationCopper(project, pads, violation)): [number, number, number, number] | null {
  const points: Vec2[] = violation.items.map((item) => item.at);
  for (const id of copper.traces) for (const point of project.pcb.traces.find((trace) => trace.id === id)?.points ?? []) points.push(point);
  for (const id of copper.vias) { const via = project.pcb.vias.find((item) => item.id === id); if (via) points.push(via.at); }
  for (const key of copper.pads) { const pad = pads.find((item) => item.key === key); if (pad) points.push([pad.x, pad.y]); }
  if (!points.length) return null;
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  // A long track is framed round the violation, not end to end.
  const [cx, cy] = violation.items[0]?.at ?? [xs[0], ys[0]], reach = 12;
  return [Math.max(Math.min(...xs), cx - reach), Math.max(Math.min(...ys), cy - reach), Math.min(Math.max(...xs), cx + reach), Math.min(Math.max(...ys), cy + reach)];
}

/** What a person sees, and in which order: errors before warnings; excluded findings and a hidden severity left out. */
export function shownViolations(violations: PcbDrcViolation[], show: { errors: boolean; warnings: boolean }): PcbDrcViolation[] {
  return violations.filter((violation) => !violation.excluded && (violation.severity === 'error' ? show.errors : show.warnings));
}

/**
 * Where on the copper the first two things a violation names come closest: where its mark goes. KiCad gives an item's
 * own anchor (a track's start), which can be far from what is wrong.
 */
export function violationSpot(project: Project, pads: PcbPad[], violation: PcbDrcViolation, copper = violationCopper(project, pads, violation)): Vec2 {
  const shapes: Vec2[][] = [
    ...copper.traces.map((id) => project.pcb.traces.find((trace) => trace.id === id)?.points ?? []),
    ...copper.vias.map((id) => { const via = project.pcb.vias.find((item) => item.id === id); return via ? [via.at] : []; }),
    ...copper.pads.map((key) => { const pad = pads.find((item) => item.key === key); return pad ? [[pad.x, pad.y] as Vec2] : []; }),
  ].filter((points) => points.length);
  if (shapes.length < 2) return violation.items[0]?.at ?? [0, 0];
  const segments = (points: Vec2[]): [Vec2, Vec2][] => points.length === 1 ? [[points[0], points[0]]] : points.slice(1).map((end, i) => [points[i], end]);
  let best: [Vec2, Vec2] = [shapes[0][0], shapes[1][0]], least = Infinity;
  for (const [a0, a1] of segments(shapes[0])) for (const [b0, b1] of segments(shapes[1])) {
    for (const [p, q] of [[a0, closest(a0, b0, b1)], [a1, closest(a1, b0, b1)], [closest(b0, a0, a1), b0], [closest(b1, a0, a1), b1]] as [Vec2, Vec2][]) {
      const d = distance(p, q);
      if (d < least) { least = d; best = [p, q]; }
    }
  }
  return [(best[0][0] + best[1][0]) / 2, (best[0][1] + best[1][1]) / 2];
}
