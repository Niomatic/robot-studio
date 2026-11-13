import { footprintSize } from '../geometry';
import { round } from '../math';
import type { ModuleLookup, PcbSide, Project, Vec2 } from '../types';
import { defOf, findNet, nextSeqId, partOf } from './shared';

/** Commands on the carrier board: outline, footprint placement, traces. */
export type PcbCommand =
  | { type: 'pcb.board'; width?: number; height?: number }
  | { type: 'pcb.place'; partId: string; x: number; y: number; rotation?: number; side?: PcbSide }
  | { type: 'pcb.unplace'; partId: string }
  | { type: 'pcb.autoplace' }
  | { type: 'pcb.trace.add'; net: string; points: Vec2[]; layer?: PcbSide; width?: number }
  | { type: 'pcb.trace.remove'; ids: string[] }
  | { type: 'pcb.trace.clear'; net?: string };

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

function removeTraces(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.remove' }>): Result {
  const gone = new Set(cmd.ids);
  const before = p.pcb.traces.length;
  p.pcb.traces = p.pcb.traces.filter((t) => !gone.has(t.id));
  return { removed: before - p.pcb.traces.length };
}

function clearTraces(p: Project, cmd: Extract<PcbCommand, { type: 'pcb.trace.clear' }>): Result {
  const before = p.pcb.traces.length;
  if (cmd.net !== undefined) {
    const net = findNet(p, cmd.net);
    p.pcb.traces = p.pcb.traces.filter((t) => t.netId !== net.id);
  } else p.pcb.traces = [];
  return { removed: before - p.pcb.traces.length };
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
  }
}
