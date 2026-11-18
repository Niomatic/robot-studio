import { drcItemLayer, type PcbDrcViolation } from '@core/pcbDrc';
import { padTouches, type PcbPad } from '@core/pcb';
import type { Project, Vec2 } from '@core/types';

/**
 * Which of the board's own tracks, vias and pads a violation names (brief 158): KiCad says where each item is and what
 * it is; the window marks the copper there. Pure, so it is tested alone.
 */

export interface ViolationCopper { traces: string[]; vias: string[]; pads: string[] }
const NEAR = .02;

function closest([px, py]: Vec2, [ax, ay]: Vec2, [bx, by]: Vec2): Vec2 {
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return [ax + t * dx, ay + t * dy];
}
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segmentDistance = (p: Vec2, a: Vec2, b: Vec2) => distance(p, closest(p, a, b));

/** The net a KiCad item names in brackets: "Track [GND] on F.Cu". */
const itemNet = (description: string) => /\[([^\]]+)\]/.exec(description)?.[1];

export function violationCopper(project: Project, pads: PcbPad[], violation: PcbDrcViolation): ViolationCopper {
  const found: ViolationCopper = { traces: [], vias: [], pads: [] };
  const netId = (name?: string) => name === undefined ? undefined : project.nets.find((net) => net.name === name)?.id;
  for (const item of violation.items) {
    const net = netId(itemNet(item.description)), layer = drcItemLayer(item.description);
    const sameNet = (id: string) => net === undefined || id === net;
    if (item.kind === 'track') {
      const trace = project.pcb.traces.filter((trace) => sameNet(trace.netId) && (!layer || trace.layer === layer))
        .map((trace) => ({ trace, distance: Math.min(...trace.points.slice(1).map((end, i) => segmentDistance(item.at, trace.points[i], end))) - trace.width / 2 }))
        .filter((entry) => entry.distance <= NEAR).sort((a, b) => a.distance - b.distance)[0]?.trace;
      if (trace && !found.traces.includes(trace.id)) found.traces.push(trace.id);
    } else if (item.kind === 'via') {
      const via = project.pcb.vias.filter((via) => sameNet(via.netId) && Math.hypot(via.at[0] - item.at[0], via.at[1] - item.at[1]) <= via.diameter / 2 + NEAR)
        .sort((a, b) => Math.hypot(a.at[0] - item.at[0], a.at[1] - item.at[1]) - Math.hypot(b.at[0] - item.at[0], b.at[1] - item.at[1]))[0];
      if (via && !found.vias.includes(via.id)) found.vias.push(via.id);
    } else if (item.kind === 'pad') {
      const pad = pads.filter((pad) => (net === undefined || pad.netId === net) && padTouches(pad, [item.at, item.at], NEAR * 2))
        .sort((a, b) => Math.hypot(a.x - item.at[0], a.y - item.at[1]) - Math.hypot(b.x - item.at[0], b.y - item.at[1]))[0];
      if (pad && !found.pads.includes(pad.key)) found.pads.push(pad.key);
    }
  }
  return found;
}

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
