import { drcItemLayer, type PcbDrcViolation } from './pcbDrc';
import { padTouches, type PcbPad } from './pcb';
import type { Project, Vec2 } from './types';

/**
 * Which of the board's own tracks, vias and pads a KiCad violation names (brief 158): KiCad says where each item is and what
 * it is, the board's copper there is found by position, net and layer. The window marks it; agents are given its ids
 * (brief 170) to remove or resize it. Pure.
 */

export interface ViolationCopper { traces: string[]; vias: string[]; pads: string[] }
const NEAR = .02;

export function closestOnSegment([px, py]: Vec2, [ax, ay]: Vec2, [bx, by]: Vec2): Vec2 {
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return [ax + t * dx, ay + t * dy];
}
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segmentDistance = (p: Vec2, a: Vec2, b: Vec2) => distance(p, closestOnSegment(p, a, b));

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
