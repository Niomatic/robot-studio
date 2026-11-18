import { padPosition, pcbPads, type PcbPad } from './pcb';
import { resolvedFootprint } from './pcbFootprint';
import { boardShape, cutoutRing } from './pcbOutline';
import { pcbConfiguration, type PcbConfiguration, type PcbCopperLayer, type PcbStackup } from './pcbConfiguration';
import { STACK_SPEC_KEYS } from './pcbStack';
import { projectForBoard } from './boards';
import type { ModuleLookup, Project, Vec2 } from './types';
import type { PcbKeepout } from './pcbZones';
import { pcbNetRules } from './pcbNetRules';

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
  layers?: PcbCopperLayer[];
  /** The stack-up as the board writes it: the four fields, and its own layers when it has them (brief 156). */
  stackup?: PcbStackup;
  holes?: { at: Vec2; diameter: number; partId?: string }[];
  keepouts?: PcbKeepout[];
  /** Stitching vias that stay where they are: routes keep their clearance from them. */
  stitchVias?: { at: Vec2; diameter: number; clearance: number }[];
  /** Every placed part with its pads, in board coordinates. */
  parts: { id: string; courtyard?: Vec2[]; pads: { pin: string; x: number; y: number; size?: Vec2; drill?: number; side?: PcbPad['side']; shape?: PcbPad['shape']; rotation?: number }[] }[];
  /** Nets with at least two pads on the board. */
  nets: { name: string; width: number; nodes: string[]; minWidth?: number; maxWidth?: number; clearance?: number; viaDrill?: number; viaDiameter?: number }[];
  /** Foreign one-pad obstacles whose explicit class clearance differs from board defaults. */
  singlePadNets?: RouteRequest['nets'];
  rules: PcbConfiguration['rules'];
}

export interface RoutedTrace {
  net: string;
  layer: PcbCopperLayer;
  width: number;
  points: Vec2[];
}

export interface RoutedVia {
  net: string;
  at: Vec2;
  drill: number;
  diameter: number;
  /** The via stitching it belongs to, when it is one of its free vias. */
  stitch?: string;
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
  severity?: 'error' | 'warning' | 'info';
  at?: Vec2;
}

/** What routing a board did, as told to whoever asked for it. */
export interface RouteSummary {
  source?: { projectId: string; revision: number; boardId: string };
  stale?: boolean;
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

const padRef = (pad: PcbPad): string => pad.key;

/** Nets worth routing: those with two or more pads on the board. */
function boardNets(project: Project, pads: PcbPad[], minimum = 2): { id: string; name: string; nodes: string[] }[] {
  return project.nets
    .map((net) => ({ id: net.id, name: net.name, nodes: pads.filter((p) => p.netId === net.id).map(padRef) }))
    .filter((net) => net.nodes.length >= minimum);
}

function moduleHoles(project: Project, lookup: ModuleLookup): { id: string; at: Vec2; diameter: number; partId: string }[] {
  return Object.entries(project.pcb.placements).flatMap(([id, placement]) => {
    const part = project.parts.find((part) => part.id === id), def = part && lookup(part.moduleId);
    if (!def) throw new Error(`Cannot resolve PCB holes: module of ${id} is missing.`);
    return resolvedFootprint(def).holes.map((hole) => ({ id: `${id}_${hole.id}`, at: padPosition(placement, hole.at), diameter: hole.diameter, partId: id }));
  });
}

/** The board as a job for the autorouter: where the pads are and what has to be joined, at which width. */
export function routeRequest(project: Project, lookup: ModuleLookup, boardId?: string): RouteRequest {
  if (boardId !== undefined) return routeRequest(projectForBoard(project, boardId), lookup);
  const pads = pcbPads(project, lookup);
  const { rules, copperLayers, holes, stackup: resolved } = pcbConfiguration(project.pcb);
  const { copperLayers: count, thickness, copperThickness, solderMaskColor } = resolved;
  const stackup: PcbStackup = { copperLayers: count, thickness, copperThickness, solderMaskColor, ...Object.fromEntries(STACK_SPEC_KEYS.filter((key) => project.pcb.stackup?.[key] !== undefined).map((key) => [key, project.pcb.stackup![key]])) };
  const parts = Object.keys(project.pcb.placements).map((id) => {
    const part = project.parts.find((part) => part.id === id), def = part && lookup(part.moduleId);
    if (!def) throw new Error(`Cannot resolve routing courtyard: module of ${id} is missing.`);
    return { id, courtyard: resolvedFootprint(def).courtyard.map((point) => padPosition(project.pcb.placements[id], point)), pads: pads.filter((p) => p.partId === id).map((p) => ({ pin: p.key.slice(id.length + 1), x: p.x, y: p.y, size: p.size, drill: p.drill, ...(p.drill === 0 ? { side: p.side } : {}), shape: p.shape, rotation: p.rotation })) };
  });
  const allNets = boardNets(project, pads, 1).map((net) => {
    const resolved = pcbNetRules(project, lookup, net.id);
    return { name: net.name, width: resolved.trackWidth, nodes: net.nodes, ...(resolved.classId ? { minWidth: resolved.minWidth, maxWidth: resolved.maxWidth, clearance: resolved.clearance, viaDrill: resolved.viaDrill, viaDiameter: resolved.viaDiameter } : {}) };
  });
  const nets = allNets.filter((net) => net.nodes.length >= 2);
  const singlePadNets = allNets.filter((net) => net.nodes.length === 1 && net.clearance !== undefined && net.clearance !== rules.clearance);
  const keepouts = (project.pcb.keepouts ?? []).filter((region) => region.tracks || region.vias || region.pads);
  // Copper of any class keeps its widest clearance from a stitching via, which the router may not move.
  const widest = Math.max(rules.clearance, ...(pcbConfiguration(project.pcb).netClasses?.classes ?? []).map((netClass) => netClass.clearance));
  const stitchVias = project.pcb.vias.filter((via) => via.stitch !== undefined).map((via) => ({ at: via.at, diameter: via.diameter, clearance: widest }));
  return { width: project.pcb.width, height: project.pcb.height, parts: parts.filter((p) => p.pads.length), nets, rules, layers: copperLayers, stackup, holes: [...holes, ...moduleHoles(project, lookup)], ...(keepouts.length ? { keepouts: structuredClone(keepouts) } : {}), ...(stitchVias.length ? { stitchVias } : {}), ...(singlePadNets.length ? { singlePadNets } : {}) };
}

/** The board as circuit-json: outline, parts, plated pads, nets, traces and vias. */
export function boardCircuit(project: Project, lookup: ModuleLookup, boardId?: string): CircuitElement[] {
  if (boardId !== undefined) return boardCircuit(projectForBoard(project, boardId), lookup);
  const { pcb } = project;
  const { rules: R, stackup, copperLayers, holes, netClasses } = pcbConfiguration(pcb);
  const classes = netClasses?.classes ?? [];
  const minimumWidth = Math.min(R.signalWidth, R.powerWidth, ...classes.map((netClass) => netClass.minWidth));
  const minimumClearance = Math.min(R.clearance, ...classes.map((netClass) => netClass.clearance));
  const minimumViaDrill = Math.min(R.viaDrill, ...classes.map((netClass) => netClass.viaDrill ?? R.viaDrill));
  const minimumViaDiameter = Math.min(R.viaDiameter, ...classes.map((netClass) => netClass.viaDiameter ?? R.viaDiameter));
  const at = (x: number, y: number) => ({ x: +(x - pcb.width / 2).toFixed(4), y: +(pcb.height / 2 - y).toFixed(4) });
  const sub = 'sub0';
  const key = (netId: string) => `ck_${netId}`;
  const both = copperLayers;
  const out: CircuitElement[] = [
    { type: 'source_group', source_group_id: 'sg0', is_subcircuit: true, subcircuit_id: sub },
    {
      type: 'pcb_board', pcb_board_id: 'pcb_board_0', center: { x: 0, y: 0 }, width: pcb.width, height: pcb.height, thickness: stackup.thickness, num_layers: Math.max(2, stackup.copperLayers), material: 'fr4', solder_mask_color: stackup.solderMaskColor,
      min_trace_width: minimumWidth, min_trace_to_pad_edge_clearance: minimumClearance, min_pad_edge_to_pad_edge_clearance: minimumClearance, min_trace_to_hole_edge_clearance: R.clearance, min_board_edge_clearance: R.edgeClearance,
      min_via_hole_diameter: minimumViaDrill, min_via_pad_diameter: minimumViaDiameter,
      // The board's own shape (brief 159): its outline, and each cutout as an element of its own.
      ...(pcb.outline ? { outline: boardShape(pcb).outer.map(([x, y]) => at(x, y)) } : {}),
    },
    ...(pcb.outline?.cutouts ?? []).map((cutout, index): CircuitElement => cutout.kind === 'circle'
      ? { type: 'pcb_cutout', pcb_cutout_id: `pcb_cutout_${index}`, shape: 'circle', center: at(cutout.at[0], cutout.at[1]), radius: cutout.diameter / 2 }
      : { type: 'pcb_cutout', pcb_cutout_id: `pcb_cutout_${index}`, shape: 'polygon', points: cutoutRing(cutout).map(([x, y]) => at(x, y)) }),
  ];
  const pads = pcbPads(project, lookup);
  const nets = boardNets(project, pads, 1);
  const routed = new Set(nets.map((n) => n.id));
  for (const net of nets) out.push({ type: 'source_net', source_net_id: `net_${net.id}`, name: net.name, trace_width: pcbNetRules(project, lookup, net.id).trackWidth, member_source_group_ids: [], subcircuit_id: sub, subcircuit_connectivity_map_key: key(net.id) });
  for (const hole of [...holes, ...moduleHoles(project, lookup)]) out.push({ type: 'pcb_hole', pcb_hole_id: `hole_${hole.id}`, hole_shape: 'circle', hole_diameter: hole.diameter, ...at(...hole.at) });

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
      const physicalNumber = /^\d+$/.test(pad.number) ? Number(pad.number) : i + 1;
      out.push({ type: 'source_port', source_port_id: `sp_${ci}_${i}`, source_component_id: `sc${ci}`, name: pad.pinId, pin_number: physicalNumber, port_hints: [`pin${physicalNumber}`, pad.pinId], subcircuit_id: sub, ...net });
      out.push({ type: 'pcb_port', pcb_port_id: `pp_${ci}_${i}`, source_port_id: `sp_${ci}_${i}`, pcb_component_id: `pc${ci}`, ...where, layers: pad.drill === 0 ? [pad.side] : both, subcircuit_id: sub });
      if (pad.drill === 0) {
        // A surface-mount land: copper on the component's side only, turned with its part.
        const quarter = Math.abs(pad.rotation % 180) === 90, square = pad.rotation % 90 === 0;
        const land = pad.shape === 'circle' ? { shape: 'circle', radius: pad.size[0] / 2 }
          : { shape: pad.shape === 'oval' ? (square ? 'pill' : 'rotated_pill') : square ? 'rect' : 'rotated_rect', width: pad.size[quarter ? 1 : 0], height: pad.size[quarter ? 0 : 1], ...(square ? {} : { ccw_rotation: pad.rotation }), ...(pad.shape === 'oval' ? { radius: Math.min(...pad.size) / 2 } : pad.corner ? { rect_border_radius: pad.corner * Math.min(...pad.size) } : {}) };
        out.push({ type: 'pcb_smtpad', pcb_smtpad_id: `ph_${ci}_${i}`, pcb_component_id: `pc${ci}`, pcb_port_id: `pp_${ci}_${i}`, ...land, ...where, layer: pad.side, port_hints: [`pin${physicalNumber}`], subcircuit_id: sub });
        // The stencil opens over every land that takes paste; in circuit-json the paste is an element of its own.
        if (pad.paste !== false) out.push({ type: 'pcb_solder_paste', pcb_solder_paste_id: `paste_${ci}_${i}`, pcb_component_id: `pc${ci}`, pcb_smtpad_id: `ph_${ci}_${i}`, ...land, ...where, layer: pad.side, subcircuit_id: sub });
        return;
      }
      const shape = pad.shape === 'rect'
        ? { shape: 'circular_hole_with_rect_pad', hole_diameter: pad.drill, rect_pad_width: pad.size[0], rect_pad_height: pad.size[1], rect_ccw_rotation: pad.rotation }
        : pad.shape === 'oval'
          ? { shape: 'oval', hole_width: pad.drill, hole_height: pad.drill, outer_width: pad.size[0], outer_height: pad.size[1], ccw_rotation: pad.rotation }
          : { shape: 'circle', hole_diameter: pad.drill, outer_diameter: pad.size[0] };
      out.push({ type: 'pcb_plated_hole', pcb_plated_hole_id: `ph_${ci}_${i}`, pcb_component_id: `pc${ci}`, pcb_port_id: `pp_${ci}_${i}`, ...shape, ...where, layers: both, port_hints: [`pin${physicalNumber}`], subcircuit_id: sub });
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
