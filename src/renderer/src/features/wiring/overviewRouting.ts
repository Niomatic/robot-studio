import { routeConnections, outward, type WireEnd, type WireGeometry, type WireSegment } from '@core/schematicRouting';
import { expandOverviewBox, overviewBoxesOverlap, overviewGeometry, OVERVIEW_ZONE_BOUNDS, unionOverviewBoxes, overviewSegmentBlocked as segmentBlocked, type OverviewBox, type OverviewNode, type OverviewPoint, type OverviewPort, type OverviewRoute } from './overviewGeometry';
import type { SystemBundle } from './schematicBundles';
import { overviewVisibility } from './overviewVisibility';
import { placeOverviewLabel } from './overviewLabels';

const same = (a: OverviewPoint, b: OverviewPoint) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
const key = (point: OverviewPoint) => `${point.x}:${point.y}`;
const pointBox = (point: OverviewPoint): OverviewBox => ({ x0: point.x, y0: point.y, x1: point.x, y1: point.y });
const line = (a: OverviewPoint, b: OverviewPoint) => `M${a.x},${a.y}L${b.x},${b.y}`;

/** Join degree-two graph edges before rounding; each branch stays a branch of this visual bundle. */
function chains(segments: WireSegment[], junctions: OverviewPoint[], ends: WireEnd[]): OverviewPoint[][] {
  const on = ([a, b]: WireSegment, p: OverviewPoint) => (a.x === b.x ? p.x === a.x : p.y === a.y) && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
  const edges = segments.flatMap((segment): WireSegment[] => {
    const points = [...new Map([...segment, ...junctions.filter((p) => on(segment, p)), ...ends.filter((p) => on(segment, p))].map((p) => [key(p), p])).values()].sort((a, b) => a.x - b.x || a.y - b.y);
    return points.slice(1).map((p, i) => [points[i], p]);
  });
  const adjacent = new Map<string, number[]>();
  edges.forEach((edge, i) => edge.forEach((p) => adjacent.set(key(p), [...(adjacent.get(key(p)) ?? []), i])));
  const terminal = new Set(ends.map(key)), used = new Set<number>(), result: OverviewPoint[][] = [];
  const walk = (start: OverviewPoint, first: number) => {
    const points = [start]; let current = start, index = first;
    while (!used.has(index)) {
      used.add(index);
      current = same(edges[index][0], current) ? edges[index][1] : edges[index][0];
      points.push(current);
      const next = adjacent.get(key(current)) ?? [];
      if (next.length !== 2 || terminal.has(key(current))) break;
      index = next.find((candidate) => !used.has(candidate)) ?? index;
    }
    result.push(points);
  };
  edges.forEach((edge, i) => { for (const p of edge) if (!used.has(i) && ((adjacent.get(key(p))?.length ?? 0) !== 2 || terminal.has(key(p)))) walk(p, i); });
  edges.forEach((edge, i) => { if (!used.has(i)) walk(edge[0], i); });
  return result;
}

function rounded(points: OverviewPoint[], obstacles: OverviewBox[]): string {
  const clean = points.filter((p, i) => !i || i === points.length - 1 || (points[i - 1].x !== p.x || p.x !== points[i + 1].x) && (points[i - 1].y !== p.y || p.y !== points[i + 1].y));
  let path = `M${clean[0].x},${clean[0].y}`;
  for (let i = 1; i < clean.length - 1; i++) {
    const [a, p, b] = [clean[i - 1], clean[i], clean[i + 1]];
    const radius = Math.min(14, Math.hypot(p.x - a.x, p.y - a.y) / 2, Math.hypot(b.x - p.x, b.y - p.y) / 2);
    const before = { x: p.x + Math.sign(a.x - p.x) * radius, y: p.y + Math.sign(a.y - p.y) * radius };
    const after = { x: p.x + Math.sign(b.x - p.x) * radius, y: p.y + Math.sign(b.y - p.y) * radius };
    // The quadratic stays inside this convex hull. A blocked hull retains the safe original corner.
    const hull = unionOverviewBoxes([before, p, after].map(pointBox));
    path += obstacles.some((box) => overviewBoxesOverlap(hull, box)) ? `L${p.x},${p.y}` : `L${before.x},${before.y}Q${p.x},${p.y} ${after.x},${after.y}`;
  }
  const last = clean[clean.length - 1];
  return `${path}L${last.x},${last.y}`;
}

/** Batch routing reserves every label first, so later curves cannot run under earlier labels. */
function routePlan(bundles: SystemBundle[], nodes: OverviewNode[], externalLabels = false): { bundle: SystemBundle; route: OverviewRoute }[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const geometry = new Map(nodes.map((node) => [node.id, overviewGeometry(node)]));
  const hardware = [...OVERVIEW_ZONE_BOUNDS, ...nodes.flatMap((node) => { const data = geometry.get(node.id)!; return [data.avatar, ...data.captions]; })];
  const occupied = hardware.map((box) => expandOverviewBox(box, 6));
  // Callouts must not occupy the real hardware dock/escape rails used by any bundle.
  for (const node of nodes) {
    const count = bundles.filter((bundle) => bundle.nodeIds.includes(node.id)).length;
    if (!count) continue;
    const data = geometry.get(node.id)!, band = Math.min((count - 1) * 9, (data.size - 44) / 2) + 12;
    occupied.push({ x0: data.avatar.x0 - 50, y0: node.y - band, x1: data.avatar.x0 + 6, y1: node.y + band }, { x0: data.avatar.x1 - 6, y0: node.y - band, x1: data.avatar.x1 + 50, y1: node.y + band });
  }
  const content = unionOverviewBoxes([...geometry.values()].map((data) => data.bounds));
  // Keep routes in the content band instead of taking a shortcut above the fixed heading/header area.
  const ceiling = { x0: -100500, y0: -100500, x1: 100500, y1: content.y0 >= 0 ? content.y0 : content.y0 - 24 };
  occupied.push(ceiling);
  const plans = [...bundles].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map((bundle, i) => {
    const members = bundle.nodeIds.map((id) => byId.get(id)).filter((node): node is OverviewNode => !!node);
    const labelBox = { x0: content.x1 + 80, y0: Math.max(80, content.y0 + 20) + i * 64, x1: content.x1 + 238, y1: Math.max(80, content.y0 + 20) + i * 64 + 44 };
    const planned = externalLabels ? { labelBox, hub: { anchor: { x: labelBox.x0, y: (labelBox.y0 + labelBox.y1) / 2 }, x: labelBox.x0 - 26, y: (labelBox.y0 + labelBox.y1) / 2, side: 'left' as const, clearance: labelBox } } : placeOverviewLabel(bundle, members, occupied, content, i);
    const hub = planned.hub;
    occupied.push(expandOverviewBox(planned.labelBox, 6), hub.clearance);
    return { bundle, members, labelBox: planned.labelBox, hub, label: { x: (planned.labelBox.x0 + planned.labelBox.x1) / 2, y: (planned.labelBox.y0 + planned.labelBox.y1) / 2 } };
  });
  const obstacles = [ceiling, ...hardware.map((box) => expandOverviewBox(box, 10)), ...plans.map(({ labelBox }) => expandOverviewBox(labelBox, 12))];
  const foreign: WireSegment[] = [];
  const routed = new Map<string, OverviewRoute>();
  for (const plan of plans) {
    const { bundle, members, labelBox, label, hub } = plan;
    const route: OverviewRoute = { paths: [], leaders: [], ports: [], junctions: [], labelBox, label, bounds: labelBox, status: 'blocked' };
    if (members.length !== bundle.nodeIds.length || members.length < 2) { route.status = 'incomplete'; route.reason = 'A hardware endpoint is unavailable.'; routed.set(bundle.id, route); continue; }
    const dock = (node: OverviewNode): OverviewPort | undefined => {
      const data = geometry.get(node.id)!;
      const peers = plans.filter((plan) => plan.bundle.nodeIds.includes(node.id));
      const slot = peers.findIndex((plan) => plan.bundle.id === bundle.id) - (peers.length - 1) / 2;
      const offset = slot * Math.min(18, (data.size - 44) / Math.max(1, peers.length - 1));
      const preferred = hub.x < node.x ? 'left' : 'right';
      const sides = [preferred, 'top', preferred === 'left' ? 'right' : 'left', 'bottom'] as const;
      for (const side of sides) {
        const anchor = { x: side === 'left' ? data.avatar.x0 : side === 'right' ? data.avatar.x1 : node.x + offset, y: side === 'top' ? data.avatar.y0 : side === 'bottom' ? data.avatar.y1 : node.y + offset };
        const direction = outward(side), port = { nodeId: node.id, side, anchor, x: anchor.x + direction.x * 26, y: anchor.y + direction.y * 26 };
        const leadObstacles = [ceiling, ...[...OVERVIEW_ZONE_BOUNDS, ...nodes.flatMap((other) => { const g = geometry.get(other.id)!; return other.id === node.id ? g.captions : [g.avatar, ...g.captions]; })].map((box) => expandOverviewBox(box, 10))];
        const escape = { x: port.x + direction.x * 16, y: port.y + direction.y * 16 };
        if (!segmentBlocked([anchor, escape], [...leadObstacles, ...plans.map(({ labelBox }) => expandOverviewBox(labelBox, 12))])) return port;
      }
      return undefined;
    };
    route.ports = members.map(dock).filter((port): port is OverviewPort => !!port);
    const ends = [...route.ports, hub];
    let drawn: WireGeometry | null = route.ports.length === members.length ? routeConnections(ends, obstacles, [], foreign) : null;
    // Different visual bundles may cross, without a shared junction; hardware/label keepouts stay mandatory.
    if (!drawn && route.ports.length === members.length) drawn = routeConnections(ends, obstacles, [], []);
    if (!drawn && route.ports.length === members.length) drawn = overviewVisibility(ends, obstacles);
    if (!drawn) {
      const missing = members.filter((node) => !route.ports.some((port) => port.nodeId === node.id));
      route.ports = [];
      route.reason = missing.length ? `No clear connection dock at ${missing.map((node) => node.name).join(', ')}. Move overlapping hardware or leave more space.` : 'No clear route within the diagram routing budget. Move overlapping hardware or leave more space.';
      routed.set(bundle.id, route); continue;
    }
    route.status = 'routed';
    route.labelAnchor = hub.anchor;
    route.labelDock = { anchor: hub.anchor, side: hub.side };
    route.paths = chains(drawn.segments, drawn.junctions, [...route.ports, hub]).map((points) => rounded(points, obstacles));
    route.junctions = drawn.junctions;
    route.junction = drawn.junctions[0];
    route.leaders = [...route.ports.map((port) => line(port.anchor, port)), line(hub.anchor, hub)];
    route.bounds = unionOverviewBoxes([labelBox, ...drawn.segments.flat().map(pointBox), ...route.ports.map((port) => pointBox(port.anchor))]);
    foreign.push(...drawn.segments);
    routed.set(bundle.id, route);
  }
  return bundles.map((bundle) => ({ bundle, route: routed.get(bundle.id)! }));
}

/** At most two plans: compact annotations first, then one clear external callout rail if it improves connectivity. */
export function overviewRoutes(bundles: SystemBundle[], nodes: OverviewNode[]): { bundle: SystemBundle; route: OverviewRoute }[] {
  const compact = routePlan(bundles, nodes);
  const blocked = (plan: typeof compact) => plan.filter(({ route }) => route.status === 'blocked').length;
  if (!blocked(compact)) return compact;
  const rail = routePlan(bundles, nodes, true);
  return blocked(rail) < blocked(compact) ? rail : compact;
}

export const overviewRoute = (bundle: SystemBundle, nodes: OverviewNode[]): OverviewRoute => overviewRoutes([bundle], nodes)[0].route;
