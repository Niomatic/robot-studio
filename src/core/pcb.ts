import { DEG2RAD, round } from './math';
import { projectForBoard } from './boards';
import { DEFAULT_PCB_RULES, pcbConfiguration } from './pcbConfiguration';
import { resolvedFootprint } from './pcbFootprint';
import { pouredPcbZoneFill } from './pcbZones';
import { pcbPolygonEdgesNear, pcbPolygonTouchesStroke, pcbPolygonsTouch, pointInPcbPolygon } from './pcbZoneGeometry';
import type { ModuleLookup, Net, PcbPlacement, PcbSide, Project, Vec2 } from './types';

/**
 * How the board is made, mm: what a low-cost two-layer fabricator builds without extra
 * cost (JLCPCB's standard service asks for ≥ 0.127 mm tracks and gaps and ≥ 0.3 mm
 * holes; these values keep a comfortable margin). Pads are for 2.54 mm pin headers.
 */
export const PCB_RULES = DEFAULT_PCB_RULES;

/** A net that carries supply current (any supply or ground pin on it) and so gets the wider track. */
export function isSupplyNet(project: Project, lookup: ModuleLookup, net: Net): boolean {
  return net.nodes.some((node) => {
    const part = project.parts.find((p) => p.id === node.partId);
    const kind = part && lookup(part.moduleId)?.pins?.find((pin) => pin.id === node.pinId)?.kind;
    return kind === 'power_in' || kind === 'power_out' || kind === 'ground';
  });
}

/**
 * Board position of a module pad.
 * Module space is +Y up; board space is +Y down. Bottom-side parts are mirrored in X.
 * Rotation is counter-clockwise as seen on screen.
 */
export function padPosition(pl: PcbPlacement, pos: Vec2): Vec2 {
  const x = pl.side === 'bottom' ? -pos[0] : pos[0];
  const y = -pos[1];
  const a = -pl.rotation * DEG2RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [round(pl.x + x * c - y * s, 3), round(pl.y + x * s + y * c, 3)];
}

export interface PcbPad {
  /** Physical pad identity; distinct even when several pads share one logical pin. */
  key: string;
  number: string;
  partId: string;
  pinId: string;
  name: string;
  side: PcbSide;
  x: number;
  y: number;
  size: Vec2;
  drill: number;
  shape: 'circle' | 'rect' | 'oval';
  /** Rounded corners of a rectangular pad, as a share of its shorter side. */
  corner?: number;
  /** Counter-clockwise orientation, matching the board placement convention. */
  rotation: number;
  /** Its own mask (brief 159): the opening's expansion in mm, or false — covered; absent = the board's settings. */
  mask?: number | false;
  /** Its paste: false = none (its footprint's or its own), a margin in mm; absent = the whole land. */
  paste?: number | false;
  netId?: string;
  net?: string;
}

/** Every pad of every placed part, in board coordinates, with its net. */
export function pcbPads(project: Project, lookup: ModuleLookup, boardId?: string): PcbPad[] {
  if (boardId !== undefined) return pcbPads(projectForBoard(project, boardId), lookup);
  const netOf = new Map<string, { id: string; name: string }>();
  for (const n of project.nets) for (const nd of n.nodes) netOf.set(`${nd.partId}.${nd.pinId}`, { id: n.id, name: n.name });
  const pads: PcbPad[] = [];
  const { rules } = pcbConfiguration(project.pcb);
  for (const part of project.parts) {
    const pl = project.pcb.placements[part.id];
    const def = pl && lookup(part.moduleId);
    if (!pl || !def?.pins) continue;
    const footprint = resolvedFootprint(def);
    const generic = def.footprint?.pads === undefined;
    footprint.pads.forEach((pad) => {
      const pin = def.pins!.find((pin) => pin.id === pad.pinId)!;
      const [x, y] = padPosition(pl, pad.at);
      const net = netOf.get(`${part.id}.${pin.id}`), own = project.pcb.padOverrides?.[part.id]?.[pad.number];
      const paste = pad.paste === false ? false : own?.paste;
      pads.push({ key: `${part.id}.${generic ? pin.id : pad.number}`, number: pad.number, partId: part.id, pinId: pin.id, name: pin.name, side: pl.side, x, y, size: generic ? [rules.padDiameter, rules.padDiameter] : [...pad.size], drill: generic ? rules.padDrill : pad.drill, shape: pad.shape, ...(pad.corner !== undefined ? { corner: pad.corner } : {}), rotation: pl.rotation, ...(own?.mask !== undefined ? { mask: own.mask } : {}), ...(paste !== undefined && pad.drill === 0 ? { paste } : {}), ...(net ? { netId: net.id, net: net.name } : {}) });
    });
  }
  return pads;
}

export interface RatsLine {
  netId: string;
  net: string;
  from: Vec2;
  to: Vec2;
  fromPad: string;
  toPad: string;
}

const distanceToSegment = (p: Vec2, a: Vec2, b: Vec2): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

const touches = (p: Vec2, points: Vec2[], radius: number): boolean => points.some((b, i) => i > 0 && distanceToSegment(p, points[i - 1], b) <= radius + 1e-6);

function segmentsTouch(a: Vec2, b: Vec2, c: Vec2, d: Vec2, gap: number): boolean {
  const cross = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const ab = [cross(a, b, c), cross(a, b, d)];
  const cd = [cross(c, d, a), cross(c, d, b)];
  if (ab[0] * ab[1] < 0 && cd[0] * cd[1] < 0) return true;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b)) <= gap + 1e-6;
}

/** A copper stroke touches the actual rotated circular, rectangular or oval land. */
export function padTouches(pad: Pick<PcbPad, 'x' | 'y' | 'size' | 'shape' | 'rotation'>, points: Vec2[], stroke: number): boolean {
  const angle = pad.rotation * DEG2RAD, c = Math.cos(angle), s = Math.sin(angle);
  const local: Vec2[] = points.map(([x, y]) => [(x - pad.x) * c - (y - pad.y) * s, (x - pad.x) * s + (y - pad.y) * c]);
  const [w, h] = pad.size.map((size) => size / 2), radius = Math.min(w, h), gap = stroke / 2;
  if (pad.shape === 'circle') return touches([0, 0], local, radius + gap);
  if (pad.shape === 'oval') {
    const a: Vec2 = w >= h ? [radius - w, 0] : [0, radius - h];
    const b: Vec2 = [-a[0], -a[1]];
    return local.some((at, i) => i > 0 && segmentsTouch(local[i - 1], at, a, b, radius + gap));
  }
  const corners: Vec2[] = [[-w, -h], [w, -h], [w, h], [-w, h]];
  return local.some(([x, y]) => Math.abs(x) <= w && Math.abs(y) <= h) || local.some((at, i) => i > 0 && corners.some((corner, j) => segmentsTouch(local[i - 1], at, corner, corners[(j + 1) % 4], gap)));
}

function netCopperConnectivity(project: Project, lookup: ModuleLookup) {
  const pads = pcbPads(project, lookup);
  // The regions' copper is their last fill until it is rebuilt (brief 158), as in Altium and KiCad.
  const filled = pouredPcbZoneFill(project, lookup)?.zones.flatMap((zone) => zone.polygons.map((polygon) => ({ ...zone, polygon }))) ?? [];
  return project.nets.map((net) => {
    const mine = pads.filter((p) => p.netId === net.id);
    const traces = project.pcb.traces.filter((t) => t.netId === net.id);
    const vias = project.pcb.vias.filter((v) => v.netId === net.id);
    const polygons = filled.filter((zone) => zone.netId === net.id);
    const polygonStart = mine.length + traces.length + vias.length;
    const parent = Array.from({ length: polygonStart + polygons.length }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (a: number, b: number) => {
      parent[find(a)] = find(b);
    };
    // Through-hole pads and actual through vias bridge layers; crossing traces do not.
    for (let i = 0; i < mine.length; i++) {
      // A surface-mount land (drill 0) is copper on its own side only.
      traces.forEach((trace, j) => { if ((mine[i].drill > 0 || trace.layer === mine[i].side) && padTouches(mine[i], trace.points, trace.width)) union(i, mine.length + j); });
    }
    for (let i = 0; i < traces.length; i++) {
      for (let j = i + 1; j < traces.length; j++) {
        const a = traces[i], b = traces[j];
        if (a.layer !== b.layer) continue;
        if (a.points.some((p, ai) => ai > 0 && b.points.some((q, bi) => bi > 0 && segmentsTouch(a.points[ai - 1], p, b.points[bi - 1], q, (a.width + b.width) / 2)))) union(mine.length + i, mine.length + j);
      }
    }
    vias.forEach((via, i) => {
      const index = mine.length + traces.length + i;
      traces.forEach((trace, j) => { if (touches(via.at, trace.points, (via.diameter + trace.width) / 2)) union(index, mine.length + j); });
      mine.forEach((pad, j) => { if (padTouches(pad, [via.at, via.at], via.diameter)) union(index, j); });
      vias.slice(0, i).forEach((other, j) => { if (Math.hypot(other.at[0] - via.at[0], other.at[1] - via.at[1]) <= (other.diameter + via.diameter) / 2) union(index, mine.length + traces.length + j); });
    });

    polygons.forEach((zone, i) => {
      const index = polygonStart + i, polygon = zone.polygon;
      mine.forEach((pad, j) => {
        const reach = Math.hypot(pad.size[0], pad.size[1]) / 2 + 1e-5;
        if (pointInPcbPolygon([pad.x, pad.y], polygon) || pcbPolygonEdgesNear(polygon, [pad.x - reach, pad.y - reach, pad.x + reach, pad.y + reach], (a, b) => padTouches(pad, [a, b], 0))) union(index, j);
      });
      traces.forEach((trace, j) => { if (trace.layer === zone.layer && pcbPolygonTouchesStroke(polygon, trace.points, trace.width)) union(index, mine.length + j); });
      vias.forEach((via, j) => { if (pcbPolygonTouchesStroke(polygon, [via.at], via.diameter)) union(index, mine.length + traces.length + j); });
      polygons.slice(0, i).forEach((other, j) => { if (zone.layer === other.layer && pcbPolygonsTouch(polygon, other.polygon)) union(index, polygonStart + j); });
    });

    return { net, mine, find, union };
  });
}

/** Real connected pad groups before hypothetical airwire joins; used to guard native rerouting. */
export function connectedPcbPads(project: Project, lookup: ModuleLookup, boardId?: string): { netId: string; groups: string[][] }[] {
  if (boardId !== undefined) return connectedPcbPads(projectForBoard(project, boardId), lookup);
  return netCopperConnectivity(project, lookup).map(({ net, mine, find }) => {
    const groups = new Map<number, string[]>();
    mine.forEach((pad, i) => { const root = find(i), group = groups.get(root) ?? []; group.push(pad.key); groups.set(root, group); });
    return { netId: net.id, groups: [...groups.values()] };
  });
}

/**
 * Connections that still have to be routed: for every net, the shortest set of
 * straight lines joining pad groups that the existing traces do not already connect.
 */
export function ratsnest(project: Project, lookup: ModuleLookup, boardId?: string): RatsLine[] {
  if (boardId !== undefined) return ratsnest(projectForBoard(project, boardId), lookup);
  const lines: RatsLine[] = [];
  for (const { net, mine, find, union } of netCopperConnectivity(project, lookup)) {
    if (mine.length < 2) continue;
    // Kruskal over the remaining groups.
    const edges: { a: number; b: number; d: number }[] = [];
    for (let i = 0; i < mine.length; i++) {
      for (let j = i + 1; j < mine.length; j++) {
        edges.push({ a: i, b: j, d: Math.hypot(mine[i].x - mine[j].x, mine[i].y - mine[j].y) });
      }
    }
    edges.sort((p, q) => p.d - q.d);
    for (const e of edges) {
      if (find(e.a) === find(e.b)) continue;
      union(e.a, e.b);
      const A = mine[e.a];
      const B = mine[e.b];
      lines.push({ netId: net.id, net: net.name, from: [A.x, A.y], to: [B.x, B.y], fromPad: A.key, toPad: B.key });
    }
  }
  return lines;
}
