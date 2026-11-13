import { PCB_RULES, isSupplyNet, pcbPads, type PcbPad } from './pcb';
import type { ModuleLookup, PcbSide, Project, Vec2 } from './types';

/**
 * The carrier board in the two forms the EDA core (tscircuit) takes: a routing job for
 * its autorouter, and circuit-json — the open interchange format its design-rule checks
 * and its Gerber / KiCad writers read. Both are written from our own board model, so
 * traces drawn by hand are checked and exported exactly like routed ones.
 *
 * circuit-json is in mm with the origin at the board centre and +Y up; our board has its
 * origin at the top-left corner and +Y down. Everything in this file's public types is
 * in OUR coordinates; only `boardCircuit` writes the other convention.
 */

export type CircuitElement = { type: string } & Record<string, unknown>;

export interface RouteRequest {
  width: number;
  height: number;
  /** Every placed part with its pads, in board coordinates. */
  parts: { id: string; pads: { pin: string; x: number; y: number }[] }[];
  /** Nets with at least two pads on the board. */
  nets: { name: string; width: number; nodes: string[] }[];
  rules: typeof PCB_RULES;
}

export interface RoutedTrace {
  net: string;
  layer: PcbSide;
  width: number;
  points: Vec2[];
}

export interface RoutedVia {
  net: string;
  at: Vec2;
  drill: number;
  diameter: number;
}

export interface RouteResult {
  traces: RoutedTrace[];
  vias: RoutedVia[];
  ms: number;
}

/** A finding of the design-rule check, in board coordinates. */
export interface DrcFinding {
  kind: string;
  message: string;
  at?: Vec2;
}

/** What routing a board did, as told to whoever asked for it. */
export interface RouteSummary {
  nets: number;
  traces: number;
  vias: number;
  ms: number;
  /** Connections the router left open. */
  unrouted: { net: string; from: string; to: string }[];
  /** What the design-rule check says about the result. */
  problems: DrcFinding[];
  ok: boolean;
}

const padRef = (pad: PcbPad): string => `${pad.partId}.${pad.pinId}`;

/** Nets worth routing: those with two or more pads on the board. */
function boardNets(project: Project, pads: PcbPad[]): { id: string; name: string; nodes: string[] }[] {
  return project.nets
    .map((net) => ({ id: net.id, name: net.name, nodes: pads.filter((p) => p.netId === net.id).map(padRef) }))
    .filter((net) => net.nodes.length >= 2);
}

/** The board as a job for the autorouter: where the pads are and what has to be joined, at which width. */
export function routeRequest(project: Project, lookup: ModuleLookup): RouteRequest {
  const pads = pcbPads(project, lookup);
  const parts = Object.keys(project.pcb.placements).map((id) => ({ id, pads: pads.filter((p) => p.partId === id).map((p) => ({ pin: p.pinId, x: p.x, y: p.y })) }));
  const nets = boardNets(project, pads).map((net) => ({
    name: net.name,
    width: isSupplyNet(project, lookup, project.nets.find((n) => n.id === net.id)!) ? PCB_RULES.powerWidth : PCB_RULES.signalWidth,
    nodes: net.nodes,
  }));
  return { width: project.pcb.width, height: project.pcb.height, parts: parts.filter((p) => p.pads.length), nets, rules: PCB_RULES };
}

/** The board as circuit-json: outline, parts, plated pads, nets, traces and vias. */
export function boardCircuit(project: Project, lookup: ModuleLookup): CircuitElement[] {
  const { pcb } = project;
  const R = PCB_RULES;
  const at = (x: number, y: number) => ({ x: +(x - pcb.width / 2).toFixed(4), y: +(pcb.height / 2 - y).toFixed(4) });
  const sub = 'sub0';
  const key = (netId: string) => `ck_${netId}`;
  const both = ['top', 'bottom'];
  const out: CircuitElement[] = [
    { type: 'source_group', source_group_id: 'sg0', is_subcircuit: true, subcircuit_id: sub },
    {
      type: 'pcb_board', pcb_board_id: 'pcb_board_0', center: { x: 0, y: 0 }, width: pcb.width, height: pcb.height, thickness: R.thickness, num_layers: 2, material: 'fr4',
      min_trace_width: R.signalWidth, min_trace_to_pad_edge_clearance: R.clearance, min_pad_edge_to_pad_edge_clearance: R.clearance, min_trace_to_hole_edge_clearance: R.clearance, min_board_edge_clearance: R.edgeClearance,
    },
  ];
  const pads = pcbPads(project, lookup);
  const nets = boardNets(project, pads);
  const routed = new Set(nets.map((n) => n.id));
  for (const net of nets) out.push({ type: 'source_net', source_net_id: `net_${net.id}`, name: net.name, member_source_group_ids: [], subcircuit_id: sub, subcircuit_connectivity_map_key: key(net.id) });

  const portOf = new Map<string, string>();
  Object.keys(pcb.placements).forEach((partId, ci) => {
    const pl = pcb.placements[partId];
    const part = project.parts.find((p) => p.id === partId);
    out.push({ type: 'source_component', source_component_id: `sc${ci}`, ftype: 'simple_chip', name: partId, display_value: part?.name, subcircuit_id: sub });
    out.push({ type: 'pcb_component', pcb_component_id: `pc${ci}`, source_component_id: `sc${ci}`, center: at(pl.x, pl.y), width: 1, height: 1, layer: pl.side, rotation: pl.rotation, subcircuit_id: sub });
    pads.filter((p) => p.partId === partId).forEach((pad, i) => {
      const where = at(pad.x, pad.y);
      const net = pad.netId && routed.has(pad.netId) ? { subcircuit_connectivity_map_key: key(pad.netId) } : {};
      portOf.set(padRef(pad), `sp_${ci}_${i}`);
      out.push({ type: 'source_port', source_port_id: `sp_${ci}_${i}`, source_component_id: `sc${ci}`, name: pad.pinId, pin_number: i + 1, port_hints: [`pin${i + 1}`, pad.pinId], subcircuit_id: sub, ...net });
      out.push({ type: 'pcb_port', pcb_port_id: `pp_${ci}_${i}`, source_port_id: `sp_${ci}_${i}`, pcb_component_id: `pc${ci}`, ...where, layers: both, subcircuit_id: sub });
      out.push({ type: 'pcb_plated_hole', pcb_plated_hole_id: `ph_${ci}_${i}`, pcb_component_id: `pc${ci}`, pcb_port_id: `pp_${ci}_${i}`, shape: 'circle', ...where, hole_diameter: R.padDrill, outer_diameter: R.padDiameter, layers: both, port_hints: [`pin${i + 1}`], subcircuit_id: sub });
    });
  });
  for (const net of nets) {
    net.nodes.forEach((node, i) => out.push({ type: 'source_trace', source_trace_id: `st_${net.id}_${i}`, connected_source_port_ids: [portOf.get(node)], connected_source_net_ids: [`net_${net.id}`], subcircuit_id: sub, subcircuit_connectivity_map_key: key(net.id) }));
  }

  const traces = pcb.traces.filter((t) => routed.has(t.netId));
  for (const t of traces) {
    out.push({
      type: 'pcb_trace', pcb_trace_id: `tr_${t.id}`, source_trace_id: `st_${t.netId}_0`, connection_name: `net_${t.netId}`, subcircuit_id: sub, subcircuit_connectivity_map_key: key(t.netId),
      route: t.points.map((p) => ({ route_type: 'wire', ...at(p[0], p[1]), width: t.width, layer: t.layer })),
    });
  }
  for (const v of pcb.vias) {
    // The checks take a via without a trace of its own net for a foreign obstacle, so it names one.
    const mine = traces.find((t) => t.netId === v.netId);
    if (!mine) continue;
    out.push({ type: 'pcb_via', pcb_via_id: `via_${v.id}`, pcb_trace_id: `tr_${mine.id}`, ...at(v.at[0], v.at[1]), hole_diameter: v.drill, outer_diameter: v.diameter, layers: both, from_layer: 'top', to_layer: 'bottom', subcircuit_id: sub, subcircuit_connectivity_map_key: key(v.netId) });
  }
  return out;
}
