import type { RoutedTrace, RoutedVia } from '../boardCircuit';
import { footprintSize } from '../geometry';
import { round } from '../math';
import { PCB_RULES } from '../pcb';
import type { ModuleLookup, PcbSide, Project, Vec2 } from '../types';
import { defOf, findNet, nextSeqId, partOf } from './shared';

/** Commands on the carrier board: outline, footprint placement, traces and vias. */
export type PcbCommand =
  | { type: 'pcb.board'; width?: number; height?: number }
  | { type: 'pcb.place'; partId: string; x: number; y: number; rotation?: number; side?: PcbSide }
  | { type: 'pcb.unplace'; partId: string }
  | { type: 'pcb.autoplace' }
  | { type: 'pcb.trace.add'; net: string; points: Vec2[]; layer?: PcbSide; width?: number }
  /** Removes traces and vias by id. */
  | { type: 'pcb.trace.remove'; ids: string[] }
  /** Removes the traces and vias of one net, or of the whole board. */
  | { type: 'pcb.trace.clear'; net?: string }
  | { type: 'pcb.via.add'; net: string; at: Vec2; drill?: number; diameter?: number }
  /** Replaces all the copper of the board at once — what the autorouter hands back. */
  | { type: 'pcb.route.set'; traces: RoutedTrace[]; vias: RoutedVia[] };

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
  if (![cmd.x, cmd.y].every(Number.isFinite)) throw new Error('x and y must be numbers (mm from the board top-left corner).');
  const prev = p.pcb.placements[part.id];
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
  delete p.pcb.placements[cmd.partId];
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
  const ok = Array.isArray(cmd.points) && cmd.points.length >= 2 && cmd.points.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite));
  if (!ok) throw new Error('points must be at least two [x, y] positions in board mm.');
  const width = cmd.width ?? 0.5;
  if (!Number.isFinite(width) || width < 0.1 || width > 10) throw new Error('Trace width must be between 0.1 and 10 mm.');
  const id = nextSeqId(p.pcb.traces, 'TR');
  p.pcb.traces.push({ id, netId: net.id, layer: cmd.layer ?? 'top', width, points: cmd.points.map((q) => [round(q[0], 3), round(q[1], 3)]) });
  return { id, net: net.name };
}

const isPoint = (q: unknown): q is Vec2 => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite);

function addVia(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.via.add' }>): Result {
  const net = findNet(p, cmd.net);
  if (!isPoint(cmd.at)) throw new Error('at must be an [x, y] position in board mm.');
  const drill = cmd.drill ?? PCB_RULES.viaDrill;
  const diameter = cmd.diameter ?? PCB_RULES.viaDiameter;
  if (!(drill >= 0.2 && diameter >= drill + 0.2 && diameter <= 5)) throw new Error('A via needs a hole of at least 0.2 mm and copper at least 0.2 mm wider than the hole (at most 5 mm).');
  const id = nextSeqId(p.pcb.vias, 'VI');
  p.pcb.vias.push({ id, netId: net.id, at: [round(cmd.at[0], 3), round(cmd.at[1], 3)], drill, diameter });
  return { id, net: net.name };
}

function setRoute(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.route.set' }>): Result {
  if (!Array.isArray(cmd.traces) || !Array.isArray(cmd.vias)) throw new Error('traces and vias must be lists.');
  const traces = cmd.traces.map((t, i) => {
    if (!Array.isArray(t.points) || t.points.length < 2 || !t.points.every(isPoint)) throw new Error(`Trace ${i + 1} needs at least two [x, y] points.`);
    return { id: `TR${i + 1}`, netId: findNet(p, t.net).id, layer: t.layer === 'bottom' ? ('bottom' as const) : ('top' as const), width: round(t.width, 3), points: t.points.map((q) => [round(q[0], 3), round(q[1], 3)] as Vec2) };
  });
  const vias = cmd.vias.map((v, i) => {
    if (!isPoint(v.at)) throw new Error(`Via ${i + 1} needs an [x, y] position.`);
    return { id: `VI${i + 1}`, netId: findNet(p, v.net).id, at: [round(v.at[0], 3), round(v.at[1], 3)] as Vec2, drill: round(v.drill, 3), diameter: round(v.diameter, 3) };
  });
  p.pcb.traces = traces;
  p.pcb.vias = vias;
  return { traces: traces.length, vias: vias.length };
}

function removeTraces(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.remove' }>): Result {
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
  switch (cmd.type) {
    case 'pcb.board':
      return board(p, cmd);
    case 'pcb.place':
      return place(p, cmd, lookup);
    case 'pcb.unplace':
      return unplace(p, cmd);
    case 'pcb.autoplace':
      return autoplace(p, lookup);
    case 'pcb.trace.add':
      return addTrace(p, cmd);
    case 'pcb.trace.remove':
      return removeTraces(p, cmd);
    case 'pcb.trace.clear':
      return clearTraces(p, cmd);
    case 'pcb.via.add':
      return addVia(p, cmd);
    case 'pcb.route.set':
      return setRoute(p, cmd);
  }
}
