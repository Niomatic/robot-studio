import { DEG2RAD, round } from './math';
import type { ModuleLookup, Net, PcbPlacement, PcbSide, Project, Vec2 } from './types';

/**
 * How the board is made, mm: what a low-cost two-layer fabricator builds without extra
 * cost (JLCPCB's standard service asks for ≥ 0.127 mm tracks and gaps and ≥ 0.3 mm
 * holes; these values keep a comfortable margin). Pads are for 2.54 mm pin headers.
 */
export const PCB_RULES = { signalWidth: 0.25, powerWidth: 0.6, clearance: 0.2, edgeClearance: 0.5, padDrill: 1.0, padDiameter: 1.7, viaDrill: 0.4, viaDiameter: 0.8, thickness: 1.6 } as const;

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
  partId: string;
  pinId: string;
  name: string;
  side: PcbSide;
  x: number;
  y: number;
  netId?: string;
  net?: string;
}

/** Every pad of every placed part, in board coordinates, with its net. */
export function pcbPads(project: Project, lookup: ModuleLookup): PcbPad[] {
  const netOf = new Map<string, { id: string; name: string }>();
  for (const n of project.nets) for (const nd of n.nodes) netOf.set(`${nd.partId}.${nd.pinId}`, { id: n.id, name: n.name });
  const pads: PcbPad[] = [];
  for (const part of project.parts) {
    const pl = project.pcb.placements[part.id];
    const def = pl && lookup(part.moduleId);
    if (!pl || !def?.pins) continue;
    def.pins.forEach((pin, i) => {
      // Pins without a footprint position are laid out in a row so they stay reachable.
      const pos: Vec2 = pin.pos ?? [(i - (def.pins!.length - 1) / 2) * 2.54, 0];
      const [x, y] = padPosition(pl, pos);
      const net = netOf.get(`${part.id}.${pin.id}`);
      pads.push({ partId: part.id, pinId: pin.id, name: pin.name, side: pl.side, x, y, ...(net ? { netId: net.id, net: net.name } : {}) });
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

const PAD_SNAP = 0.8;

/**
 * Connections that still have to be routed: for every net, the shortest set of
 * straight lines joining pad groups that the existing traces do not already connect.
 */
export function ratsnest(project: Project, lookup: ModuleLookup): RatsLine[] {
  const pads = pcbPads(project, lookup);
  const lines: RatsLine[] = [];
  for (const net of project.nets) {
    const mine = pads.filter((p) => p.netId === net.id);
    if (mine.length < 2) continue;
    const parent = mine.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (a: number, b: number) => {
      parent[find(a)] = find(b);
    };
    // Pads touched by the same chain of traces are already connected.
    const traces = project.pcb.traces.filter((t) => t.netId === net.id);
    const near = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= PAD_SNAP;
    const groups: number[][] = traces.map((t) => mine.map((pad, i) => (t.points.some((pt) => near(pt, [pad.x, pad.y])) ? i : -1)).filter((i) => i >= 0));
    // Merge traces that share a vertex into one electrical group.
    const tParent = traces.map((_, i) => i);
    const tFind = (i: number): number => (tParent[i] === i ? i : (tParent[i] = tFind(tParent[i])));
    for (let i = 0; i < traces.length; i++) {
      for (let j = i + 1; j < traces.length; j++) {
        if (traces[i].points.some((p) => traces[j].points.some((q) => near(p, q)))) tParent[tFind(i)] = tFind(j);
      }
    }
    const byRoot = new Map<number, number[]>();
    groups.forEach((g, i) => {
      const r = tFind(i);
      byRoot.set(r, [...(byRoot.get(r) ?? []), ...g]);
    });
    for (const g of byRoot.values()) for (let i = 1; i < g.length; i++) union(g[0], g[i]);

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
      lines.push({ netId: net.id, net: net.name, from: [A.x, A.y], to: [B.x, B.y], fromPad: `${A.partId}.${A.pinId}`, toPad: `${B.partId}.${B.pinId}` });
    }
  }
  return lines;
}
