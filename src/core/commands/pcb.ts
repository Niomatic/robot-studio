import type { RoutedTrace, RoutedVia } from '../boardCircuit';
import { boardById, boardLayout, boardOfPart, projectForBoard } from '../boards';
import { footprintSize } from '../geometry';
import { round } from '../math';
import { MAX_PCB_COORDINATE, pcbConfiguration, type PcbCopperLayer } from '../pcbConfiguration';
import { pcbRoutingSource } from '../pcbRoutingSource';
import type { ModuleLookup, PcbPlacement, PcbSide, PcbTrace, PcbVia, Project, Vec2 } from '../types';
import { defOf, findNet, nextSeqId, partOf } from './shared';

/** Commands on the carrier board: outline, footprint placement, traces and vias. */
type PcbCommandValue =
  | { type: 'pcb.board'; width?: number; height?: number }
  | { type: 'pcb.place'; partId: string; x: number; y: number; rotation?: number; side?: PcbSide; expected?: PcbPlacement | null }
  | { type: 'pcb.unplace'; partId: string; expected?: PcbPlacement | null }
  | { type: 'pcb.autoplace' }
  | { type: 'pcb.trace.add'; net: string; points: Vec2[]; layer?: PcbCopperLayer; width?: number }
  | { type: 'pcb.path.add'; net: string; stretches: { layer: PcbCopperLayer; points: Vec2[] }[]; width?: number; expectedSource?: string }
  /** Removes traces and vias by id. */
  | { type: 'pcb.trace.remove'; ids: string[]; expected?: Record<string, PcbTrace | PcbVia | null> }
  /** Removes the traces and vias of one net, or of the whole board. */
  | { type: 'pcb.trace.clear'; net?: string }
  | { type: 'pcb.via.add'; net: string; at: Vec2; drill?: number; diameter?: number }
  /** Replaces all the copper of the board at once — what the autorouter hands back. */
  | { type: 'pcb.route.set'; traces: RoutedTrace[]; vias: RoutedVia[] };

export type PcbCommand = PcbCommandValue & { boardId?: string; projectId?: string };

type Result = Record<string, unknown>;

function board(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.board' }>): Result {
  for (const k of ['width', 'height'] as const) {
    const v = cmd[k];
    if (v === undefined) continue;
    if (!Number.isFinite(v) || v < 5 || v > 1000) throw new Error(`Board ${k} must be between 5 and 1000 mm.`);
    p.pcb[k] = round(v, 2);
  }
  return { width: p.pcb.width, height: p.pcb.height };
}

function place(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.place' }>, lookup: ModuleLookup): Result {
  const part = partOf(p, cmd.partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.pins?.length) throw new Error(`${part.id} has no electrical pins, so it has no PCB footprint.`);
  if (![cmd.x, cmd.y].every(coordinate)) throw new Error(`x and y must be finite board coordinates within ±${MAX_PCB_COORDINATE} mm.`);
  if (cmd.rotation !== undefined && !Number.isFinite(cmd.rotation)) throw new Error('Footprint rotation must be finite degrees.');
  if (cmd.side !== undefined && cmd.side !== 'top' && cmd.side !== 'bottom') throw new Error('A footprint must mount on top or bottom.');
  const prev = p.pcb.placements[part.id];
  if (cmd.expected !== undefined) {
    const fields = (value: PcbPlacement | undefined | null) => value ? [value.x, value.y, value.rotation, value.side] : null;
    if (JSON.stringify(fields(prev)) !== JSON.stringify(fields(cmd.expected))) throw new Error(`${part.id} moved since the gesture started. Retry from its current position.`);
  }
  p.pcb.placements[part.id] = {
    x: round(cmd.x, 3),
    y: round(cmd.y, 3),
    rotation: round((((cmd.rotation ?? prev?.rotation ?? 0) % 360) + 360) % 360, 2),
    side: cmd.side ?? prev?.side ?? 'top',
  };
  return { partId: part.id, ...p.pcb.placements[part.id] };
}

function unplace(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.unplace' }>): Result {
  partOf(p, cmd.partId);
  if (cmd.expected !== undefined) {
    const fields = (value: PcbPlacement | undefined | null) => value ? [value.x, value.y, value.rotation, value.side] : null;
    if (JSON.stringify(fields(p.pcb.placements[cmd.partId])) !== JSON.stringify(fields(cmd.expected))) throw new Error(`${cmd.partId} moved since it was read. Refresh the selection.`);
  }
  if (!p.pcb.placements[cmd.partId]) return { partId: cmd.partId };
  delete p.pcb.placements[cmd.partId];
  const affected = new Set(p.nets.filter((net) => net.nodes.some((node) => node.partId === cmd.partId)).map((net) => net.id));
  p.pcb.traces = p.pcb.traces.filter((trace) => !affected.has(trace.netId));
  p.pcb.vias = p.pcb.vias.filter((via) => !affected.has(via.netId));
  return { partId: cmd.partId };
}

function autoplace(p: Project, lookup: ModuleLookup): Result {
  const gap = 2.54;
  let x = gap;
  let y = gap;
  let rowH = 0;
  // Start below whatever is already on the board.
  for (const [id, pl] of Object.entries(p.pcb.placements)) {
    const part = p.parts.find((q) => q.id === id);
    const def = part && lookup(part.moduleId);
    if (!def) continue;
    const f = footprintSize(def);
    const h = pl.rotation % 180 === 0 ? f.height : f.width;
    y = Math.max(y, pl.y + h / 2 + gap);
  }
  const placed: string[] = [];
  let overflow = false;
  for (const part of p.parts) {
    if (p.pcb.placements[part.id]) continue;
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const f = footprintSize(def);
    if (x + f.width + gap > p.pcb.width && x > gap) {
      x = gap;
      y += rowH + gap;
      rowH = 0;
    }
    p.pcb.placements[part.id] = { x: round(x + f.width / 2, 2), y: round(y + f.height / 2, 2), rotation: 0, side: 'top' };
    if (x + f.width > p.pcb.width || y + f.height > p.pcb.height) overflow = true;
    placed.push(part.id);
    x += f.width + gap;
    rowH = Math.max(rowH, f.height);
  }
  return { placed, overflow, hint: overflow ? 'Some footprints fall outside the board outline — enlarge the board or move them.' : undefined };
}

function addTrace(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.add' }>): Result {
  const net = findNet(p, cmd.net);
  if (!net.nodes.some((node) => p.pcb.placements[node.partId])) throw new Error(`${net.name} has no placed pin on this board.`);
  const ok = Array.isArray(cmd.points) && cmd.points.length >= 2 && cmd.points.every(isPoint);
  if (!ok) throw new Error('points must be at least two [x, y] positions in board mm.');
  const width = cmd.width ?? 0.5;
  if (!Number.isFinite(width) || width < 0.1 || width > 10) throw new Error('Trace width must be between 0.1 and 10 mm.');
  const id = nextSeqId(p.pcb.traces, 'TR');
  const layer = copperLayer(p, cmd.layer ?? 'top');
  p.pcb.traces.push({ id, netId: net.id, layer, width, points: cmd.points.map((q) => [round(q[0], 3), round(q[1], 3)]) });
  return { id, net: net.name };
}

const coordinate = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_PCB_COORDINATE;
const isPoint = (q: unknown): q is Vec2 => Array.isArray(q) && q.length === 2 && q.every(coordinate);
function copperLayer(p: Project, layer: unknown): PcbCopperLayer {
  if (!pcbConfiguration(p.pcb).copperLayers.includes(layer as PcbCopperLayer)) throw new Error(`Copper layer ${String(layer)} is not enabled on this board.`);
  return layer as PcbCopperLayer;
}

function addVia(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.via.add' }>): Result {
  const net = findNet(p, cmd.net);
  if (!net.nodes.some((node) => p.pcb.placements[node.partId])) throw new Error(`${net.name} has no placed pin on this board.`);
  if (!isPoint(cmd.at)) throw new Error('at must be an [x, y] position in board mm.');
  const rules = pcbConfiguration(p.pcb).rules;
  const drill = cmd.drill ?? rules.viaDrill;
  const diameter = cmd.diameter ?? rules.viaDiameter;
  if (!(drill >= 0.2 && diameter >= drill + 0.2 && diameter <= 5)) throw new Error('A via needs a hole of at least 0.2 mm and copper at least 0.2 mm wider than the hole (at most 5 mm).');
  const id = nextSeqId(p.pcb.vias, 'VI');
  p.pcb.vias.push({ id, netId: net.id, at: [round(cmd.at[0], 3), round(cmd.at[1], 3)], drill, diameter });
  return { id, net: net.name };
}

/** One complete routed gesture, including layer transitions, is one atomic Undo step. */
function addPath(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.path.add' }>, lookup: ModuleLookup, source: Project): Result {
  if (cmd.expectedSource !== undefined) {
    const net = findNet(p, cmd.net);
    if (typeof cmd.expectedSource !== 'string' || cmd.expectedSource.length > 1024 * 1024) throw new Error('Expected PCB route source must be a bounded source string.');
    if (pcbRoutingSource(source, lookup, net.id) !== cmd.expectedSource) throw new Error('The route source changed while this path was drawn. Start the route again.');
  }
  if (!Array.isArray(cmd.stretches) || !cmd.stretches.length || cmd.stretches.length > 256) throw new Error('A PCB path needs 1–256 layer stretches.');
  for (const [i, stretch] of cmd.stretches.entries()) {
    if (!stretch || !Array.isArray(stretch.points) || !stretch.points.length || stretch.points.length > 10000 || !stretch.points.every(isPoint)) throw new Error('A PCB path needs finite board points.');
    copperLayer(p, stretch.layer);
    if (i) {
      const prior = cmd.stretches[i - 1], end = prior.points[prior.points.length - 1], start = stretch.points[0];
      if (prior.layer === stretch.layer || Math.hypot(end[0] - start[0], end[1] - start[1]) > 1e-6) throw new Error('A layer transition must share its via position and change copper layer.');
    }
  }
  if (!cmd.stretches.some((stretch) => stretch.points.length >= 2)) throw new Error('A PCB path needs at least one trace segment.');
  const traces: unknown[] = [], vias: unknown[] = [];
  cmd.stretches.forEach((stretch, i) => {
    if (stretch.points.length >= 2) traces.push(addTrace(p, { type: 'pcb.trace.add', net: cmd.net, layer: stretch.layer, points: stretch.points, width: cmd.width }).id);
    if (i) vias.push(addVia(p, { type: 'pcb.via.add', net: cmd.net, at: stretch.points[0] }).id);
  });
  return { traces, vias };
}

function setRoute(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.route.set' }>): Result {
  if (!Array.isArray(cmd.traces) || !Array.isArray(cmd.vias)) throw new Error('traces and vias must be lists.');
  const traces = cmd.traces.map((t, i) => {
    if (!Array.isArray(t.points) || t.points.length < 2 || !t.points.every(isPoint)) throw new Error(`Trace ${i + 1} needs at least two [x, y] points.`);
    const net = findNet(p, t.net);
    if (!net.nodes.some((node) => p.pcb.placements[node.partId])) throw new Error(`${net.name} has no placed pin on this board.`);
    if (!Number.isFinite(t.width) || t.width < 0.1 || t.width > 10) throw new Error(`Trace ${i + 1} has an invalid width.`);
    return { id: `TR${i + 1}`, netId: net.id, layer: copperLayer(p, t.layer), width: round(t.width, 3), points: t.points.map((q) => [round(q[0], 3), round(q[1], 3)] as Vec2) };
  });
  const vias = cmd.vias.map((v, i) => {
    if (!isPoint(v.at)) throw new Error(`Via ${i + 1} needs an [x, y] position.`);
    const net = findNet(p, v.net);
    if (!net.nodes.some((node) => p.pcb.placements[node.partId])) throw new Error(`${net.name} has no placed pin on this board.`);
    if (!Number.isFinite(v.drill) || !Number.isFinite(v.diameter) || v.drill < 0.2 || v.diameter < v.drill + 0.2 || v.diameter > 5) throw new Error(`Via ${i + 1} has invalid hole or copper dimensions.`);
    return { id: `VI${i + 1}`, netId: net.id, at: [round(v.at[0], 3), round(v.at[1], 3)] as Vec2, drill: round(v.drill, 3), diameter: round(v.diameter, 3) };
  });
  p.pcb.traces = traces;
  p.pcb.vias = vias;
  return { traces: traces.length, vias: vias.length };
}

function removeTraces(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.remove' }>): Result {
  if (cmd.expected !== undefined) {
    if (!cmd.expected || typeof cmd.expected !== 'object' || Array.isArray(cmd.expected)) throw new Error('Expected copper must be an ID map.');
    const value = (item: PcbTrace | PcbVia | null | undefined) => !item ? null : 'points' in item ? [item.id, item.netId, item.layer, item.width, item.points] : [item.id, item.netId, item.at, item.drill, item.diameter];
    for (const [id, expected] of Object.entries(cmd.expected)) {
      if (!cmd.ids.includes(id)) throw new Error('Expected copper IDs must also be removed.');
      const current = p.pcb.traces.find((trace) => trace.id === id) ?? p.pcb.vias.find((via) => via.id === id);
      if (JSON.stringify(value(current)) !== JSON.stringify(value(expected))) throw new Error(`Copper ${id} changed since it was selected. Select it again.`);
    }
  }
  const gone = new Set(cmd.ids);
  const before = p.pcb.traces.length + p.pcb.vias.length;
  p.pcb.traces = p.pcb.traces.filter((t) => !gone.has(t.id));
  p.pcb.vias = p.pcb.vias.filter((v) => !gone.has(v.id));
  return { removed: before - p.pcb.traces.length - p.pcb.vias.length };
}

function clearTraces(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.clear' }>): Result {
  const before = p.pcb.traces.length + p.pcb.vias.length;
  const keep = cmd.net === undefined ? null : findNet(p, cmd.net).id;
  p.pcb.traces = keep ? p.pcb.traces.filter((t) => t.netId !== keep) : [];
  p.pcb.vias = keep ? p.pcb.vias.filter((v) => v.netId !== keep) : [];
  return { removed: before - p.pcb.traces.length - p.pcb.vias.length };
}

export function applyPcbCommand(p: Project, cmd: PcbCommand, lookup: ModuleLookup): Result {
  if (cmd.projectId !== undefined && cmd.projectId !== p.id) throw new Error('The project changed during PCB editing. Retry on the current board.');
  const target = boardById(p, cmd.boardId);
  const selected = { ...p, pcb: boardLayout(p, target.id) };
  if (cmd.type === 'pcb.place') {
    const part = partOf(p, cmd.partId);
    const owner = boardOfPart(p, part.id);
    if (owner && owner !== target.id) throw new Error(`${part.id} belongs to ${owner}; assign it to ${target.id} before placing it there.`);
    part.boardId = target.id;
  }
  if (cmd.type === 'pcb.unplace' && selected.pcb.placements[cmd.partId]) partOf(p, cmd.partId).boardId = target.id;
  if (cmd.type === 'pcb.autoplace') {
    selected.parts = p.parts.filter((part) => {
      const owner = boardOfPart(p, part.id);
      return owner === target.id || (owner === null && target.id === boardById(p).id);
    });
    const result = autoplace(selected, lookup);
    for (const id of result.placed as string[]) partOf(p, id).boardId = target.id;
    return { ...result, boardId: target.id };
  }
  switch (cmd.type) {
    case 'pcb.board':
      { const result = board(selected, cmd); pcbConfiguration(selected.pcb); return result; }
    case 'pcb.place':
      return place(selected, cmd, lookup);
    case 'pcb.unplace':
      return unplace(selected, cmd);
    case 'pcb.trace.add':
      return addTrace(selected, cmd);
    case 'pcb.path.add':
      return addPath(selected, cmd, lookup, projectForBoard(p, target.id));
    case 'pcb.trace.remove':
      return removeTraces(selected, cmd);
    case 'pcb.trace.clear':
      return clearTraces(selected, cmd);
    case 'pcb.via.add':
      return addVia(selected, cmd);
    case 'pcb.route.set':
      return setRoute(selected, cmd);
  }
}
