import { pcbTraceAnchor } from '@core/pcbRouteAnchor';
import type { Project, Vec2 } from '@core/types';
import type { NativeRouteCandidate } from '@core/pcbNativeRouting';

/** A fixed corner has no new leg: KiCad may mark its zero-length head blocked, but a via can start there. */
export function nativeEmptyHeadAt(candidate: NativeRouteCandidate, at: Vec2): boolean {
  return candidate.heads?.some((head) => head.points.length > 0 && head.points.every((point) => Math.hypot(point[0] - at[0], point[1] - at[1]) < .0000005)) ?? false;
}

/** Stored polylines have several native source edges; candidate tracks already have native IDs. */
export function nativeCopperAnchor(project: Project, id: string, at: Vec2, native: boolean): { id: string; netId: string; at: Vec2 } | null {
  const via = project.pcb.vias.find((via) => via.id === id);
  if (via) return { id, netId: via.netId, at: via.at };
  const trace = project.pcb.traces.find((trace) => trace.id === id);
  if (!trace) return null;
  let nearest: { id: string; netId: string; at: Vec2 } | null = null, distance = Infinity;
  trace.points.slice(1).forEach((end, index) => {
    if (trace.points[index][0] === end[0] && trace.points[index][1] === end[1]) return;
    const point = pcbTraceAnchor({ ...trace, points: [trace.points[index], end] }, at), d = Math.hypot(point[0] - at[0], point[1] - at[1]);
    if (d < distance) { distance = d; nearest = { id: native ? id : id + ':' + index, netId: trace.netId, at: point }; }
  });
  return nearest;
}

/** Existing copper displaced by PNS stays legible while unrelated nets are dimmed. */
export function nativeChangedCopper(project: Project, candidate: NativeRouteCandidate): Set<string> {
  const segments = new Map(project.pcb.traces.flatMap((trace) => trace.points.slice(1).map((end, i) => [trace.id + ':' + i, [trace.points[i], end]] as const)));
  const same = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) < .0000005 && Math.abs(a[1] - b[1]) < .0000005;
  const changed = new Set<string>();
  for (const trace of candidate.traces) {
    const before = trace.sourceId && segments.get(trace.sourceId);
    if (before && !(same(before[0], trace.points[0]) && same(before[1], trace.points[1]) || same(before[1], trace.points[0]) && same(before[0], trace.points[1]))) changed.add(trace.id);
  }
  for (const via of candidate.vias) {
    const before = via.sourceId && project.pcb.vias.find((item) => item.id === via.sourceId);
    if (before && !same(before.at, via.at)) changed.add(via.id);
  }
  return changed;
}
