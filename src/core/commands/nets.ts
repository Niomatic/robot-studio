import { mergeBusMembers } from '../schematicBuses';
import { arrangeSchematic } from '../schematic';
import { boardLayout, projectBoards, projectForBoard } from '../boards';
import { projectForSchematicSheet } from '../schematicSheets';
import { round } from '../math';
import { mergeSchematicWires, setDrawnAsLabels, validateSchematicWires, type SchematicWire } from '../schematicWires';
import { mergePcbNetClassReferences } from '../pcbNetClassReferences';
import type { ModuleLookup, Net, PinRef, Project, Vec2 } from '../types';
import { keptMarks, mirrorOf, turnOf } from './parts';
import { AUTO_NET, defOf, findNet, nextAutoNetName, nextSeqId, partOf, pruneNets, uniqueNetName } from './shared';

/** Commands on the wiring: nets that join pins, and where the symbols sit on the sheet. */
export type NetCommand =
  /** `via` draws the run between two pins through these corners, as the person clicked them (brief 166). */
  | { type: 'net.connect'; pins: PinRef[]; name?: string; net?: string; via?: Vec2[]; /** The run's corners are 45° bends (brief 166, S3b). */ diagonal?: boolean }
  | { type: 'net.disconnect'; pins: PinRef[] }
  | { type: 'net.remove'; net: string }
  | { type: 'net.rename'; net: string; name: string }
  /** Puts every symbol of the wiring sheet back in tidy columns. */
  | { type: 'schematic.arrange'; boardId?: string | null; sheetId?: string }
  /** Moves a symbol on its sheet and joins the pins that came to rest on a pin or a wire, as one step (brief 136). */
  | { type: 'schematic.move'; id: string; x: number; y: number; rotation?: number; mirror?: boolean; connect: PinRef[][] }
  /** Moves several symbols together by (dx, dy): runs drawn by hand between two of them move along; joins what their pins came to rest on. */
  | { type: 'schematic.shift'; ids: string[]; dx: number; dy: number; connect?: PinRef[][] }
  /** Flags pins as left unconnected on purpose (on: true), or takes the flags away (a no-connect flag, as in KiCad). */
  | { type: 'schematic.noConnect'; pins: PinRef[]; on: boolean }
  /** How one net is drawn on its sheet: pin-to-pin runs with bend points; null draws it automatically again. */
  | { type: 'schematic.wires.set'; net: string; wires: SchematicWire[] | null }
  /** Draws a net with a label at each pin (true) or as wires again (false), where it could be wires. */
  | { type: 'schematic.labels'; net: string; labels: boolean };

type Result = Record<string, unknown>;

const samePin = (a: PinRef, b: PinRef) => a.partId === b.partId && a.pinId === b.pinId;

function checkPin(p: Project, lookup: ModuleLookup, ref: PinRef): void {
  const part = partOf(p, ref.partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.pins?.some((x) => x.id === ref.pinId)) {
    const pins = def.pins?.map((x) => x.id).join(', ') || 'none (this part has no electrical pins)';
    throw new Error(`Pin "${ref.partId}.${ref.pinId}" does not exist. Pins of ${ref.partId}: ${pins}.`);
  }
}

function voltageLabel(v: number): string {
  const whole = Math.trunc(v);
  const frac = Math.round((v - whole) * 10);
  return frac ? `${whole}V${frac}` : `${whole}V`;
}

function suggestNetName(p: Project, lookup: ModuleLookup, net: Net): string {
  let power: number | undefined;
  let ground = false;
  for (const nd of net.nodes) {
    const part = p.parts.find((x) => x.id === nd.partId);
    const pin = part && lookup(part.moduleId)?.pins?.find((x) => x.id === nd.pinId);
    if (pin?.kind === 'ground') ground = true;
    if (pin?.kind === 'power_out' && pin.voltage !== undefined) power ??= pin.voltage;
  }
  if (ground) return uniqueNetName(p, 'GND', net.id);
  if (power !== undefined) return uniqueNetName(p, voltageLabel(power), net.id);
  return nextAutoNetName(p, net.id);
}

function connect(p: Project, cmd: Extract<NetCommand, { type: 'net.connect' }>, lookup: ModuleLookup): Result {
  const refs: PinRef[] = [];
  for (const r of cmd.pins) if (!refs.some((x) => samePin(x, r))) refs.push({ partId: r.partId, pinId: r.pinId });
  refs.forEach((r) => checkPin(p, lookup, r));
  const target = cmd.net !== undefined ? findNet(p, cmd.net) : undefined;
  if (!target && refs.length < 2) throw new Error('Give at least two pins to connect, or name an existing net to add a single pin to it.');
  if (cmd.via !== undefined && cmd.net !== undefined) throw new Error('via draws a run between two pins; it cannot be given with net.');
  if (!refs.length) throw new Error('No pins given.');
  const touched = p.nets.filter((n) => n !== target && n.nodes.some((nd) => refs.some((r) => samePin(r, nd))));
  let net = target ?? touched.shift();
  if (!net) {
    net = { id: nextSeqId(p.nets, 'N'), name: '', nodes: [] };
    p.nets.push(net);
  }
  for (const other of touched) {
    if (other === net) continue;
    mergePcbNetClassReferences(p, net.id, other.id);
    for (const nd of other.nodes) if (!net.nodes.some((x) => samePin(x, nd))) net.nodes.push(nd);
    if ((!net.name || AUTO_NET.test(net.name)) && other.name && !AUTO_NET.test(other.name)) net.name = other.name;
    for (const board of projectBoards(p)) {
      const pcb = boardLayout(p, board.id);
      for (const copper of [...pcb.traces, ...pcb.vias]) if (copper.netId === other.id) copper.netId = net.id;
      for (const zone of pcb.zones ?? []) if (zone.netId === other.id) zone.netId = net.id;
    }
    mergeSchematicWires(p, net.id, other.id);
    mergeBusMembers(p, net.id, other.id);
    p.nets = p.nets.filter((n) => n !== other);
  }
  for (const r of refs) if (!net.nodes.some((x) => samePin(x, r))) net.nodes.push(r);
  // A pin that is connected is no longer left unconnected on purpose: its flag goes.
  for (const r of refs) clearNoConnect(p, r);
  if (cmd.name) net.name = uniqueNetName(p, cmd.name, net.id);
  else if (!net.name || AUTO_NET.test(net.name)) net.name = suggestNetName(p, lookup, net);
  if (cmd.via !== undefined) drawRun(p, net, refs, cmd.via, cmd.diagonal === true);
  return { net: net.name, netId: net.id, pins: net.nodes.map((nd) => `${nd.partId}.${nd.pinId}`), ...(cmd.via !== undefined ? { drawn: true } : {}) };
}

/** The run between two pins just connected, drawn through the corners given — in place of any earlier run between them. */
function drawRun(p: Project, net: Net, refs: PinRef[], via: Vec2[], diagonal: boolean): void {
  if (refs.length !== 2) throw new Error('via draws the run between exactly two pins: give two pins.');
  const [from, to] = refs;
  const others = (p.schematicWires?.[net.id] ?? []).filter((wire) => !(samePin(wire.from, from) && samePin(wire.to, to) || samePin(wire.from, to) && samePin(wire.to, from)));
  p.schematicWires = { ...p.schematicWires, [net.id]: validateSchematicWires(net, [...others, { from, to, via, ...(diagonal ? { diagonal: true } : {}) }]) };
}

function disconnect(p: Project, cmd: Extract<NetCommand, { type: 'net.disconnect' }>, lookup: ModuleLookup): Result {
  if (!cmd.pins.length) throw new Error('No pins given.');
  const removed: string[] = [];
  for (const r of cmd.pins) {
    checkPin(p, lookup, r);
    for (const n of p.nets) {
      const before = n.nodes.length;
      n.nodes = n.nodes.filter((nd) => !samePin(nd, r));
      if (n.nodes.length !== before) {
        removed.push(`${r.partId}.${r.pinId}`);
        for (const board of projectBoards(p)) {
          const pcb = boardLayout(p, board.id);
          if (pcb.placements[r.partId]) {
            pcb.traces = pcb.traces.filter((trace) => trace.netId !== n.id);
            pcb.vias = pcb.vias.filter((via) => via.netId !== n.id);
          }
        }
      }
    }
  }
  pruneNets(p);
  return { disconnected: removed };
}

function remove(p: Project, cmd: Extract<NetCommand, { type: 'net.remove' }>): Result {
  const net = findNet(p, cmd.net);
  p.nets = p.nets.filter((n) => n !== net);
  pruneNets(p);
  return { removed: net.name };
}

function rename(p: Project, cmd: Extract<NetCommand, { type: 'net.rename' }>): Result {
  const net = findNet(p, cmd.net);
  net.name = uniqueNetName(p, cmd.name, net.id);
  return { netId: net.id, net: net.name };
}

function arrange(p: Project, lookup: ModuleLookup, boardId?: string | null, sheetId?: string): Result {
  if (sheetId !== undefined && boardId === null) throw new Error('A schematic sheet needs a physical board.');
  const target = sheetId !== undefined ? projectForSchematicSheet(p, boardId ?? undefined, sheetId) : boardId === undefined ? p : projectForBoard(p, boardId);
  const places = arrangeSchematic(target, lookup);
  for (const part of p.parts) if (places[part.id]) part.schematic = { ...places[part.id], ...(part.schematic?.rotation ? { rotation: part.schematic.rotation } : {}), ...(part.schematic?.units ? { units: part.schematic.units } : {}) };
  // Runs drawn by hand between symbols that were moved apart would make no sense: they are drawn automatically again.
  for (const net of p.nets) if (p.schematicWires?.[net.id] && net.nodes.some((node) => places[node.partId])) delete p.schematicWires[net.id];
  return { arranged: Object.keys(places).length };
}

function move(p: Project, cmd: Extract<NetCommand, { type: 'schematic.move' }>, lookup: ModuleLookup): Result {
  const part = partOf(p, cmd.id);
  const x = round(cmd.x, 1), y = round(cmd.y, 1);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('A symbol needs finite x and y sheet coordinates.');
  const def = defOf(lookup, part.moduleId);
  part.schematic = { x, y, ...turnOf(cmd.rotation, part, def), ...mirrorOf(cmd.mirror, part, def), ...keptMarks(part) };
  // Pairs of pins, never net ids: an earlier pair of the same move may have merged the net a later one names.
  const connected = (cmd.connect ?? []).map((pins) => connect(p, { type: 'net.connect', pins }, lookup).net);
  return { id: part.id, schematic: part.schematic, connected };
}

function shift(p: Project, cmd: Extract<NetCommand, { type: 'schematic.shift' }>, lookup: ModuleLookup): Result {
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Name the symbols to move.');
  if (!Number.isFinite(cmd.dx) || !Number.isFinite(cmd.dy) || Math.abs(cmd.dx) > 1e5 || Math.abs(cmd.dy) > 1e5) throw new Error('dx and dy are finite sheet units within ±100000.');
  const ids = new Set(cmd.ids);
  const parts = [...ids].map((id) => partOf(p, id));
  for (const part of parts) if (!defOf(lookup, part.moduleId).pins?.length) throw new Error(`${part.id} has no symbol on the schematic: it has no electrical pins.`);
  const dx = round(cmd.dx, 1), dy = round(cmd.dy, 1);
  for (const part of parts) {
    const at = part.schematic ?? { x: 60, y: 40 };
    part.schematic = { ...at, x: round(at.x + dx, 1), y: round(at.y + dy, 1) };
  }
  // A run drawn by hand between two symbols that move together moves with them; one that leaves the group turns a corner at its pin.
  let carried = 0;
  for (const wires of Object.values(p.schematicWires ?? {})) for (const wire of wires) {
    if (!ids.has(wire.from.partId) || !ids.has(wire.to.partId)) continue;
    wire.via = wire.via.map(([x, y]) => [round(x + dx, 1), round(y + dy, 1)]);
    carried++;
  }
  const connected = (cmd.connect ?? []).map((pins) => connect(p, { type: 'net.connect', pins }, lookup).net);
  return { moved: [...ids], by: [dx, dy], wiresCarried: carried, connected };
}

function clearNoConnect(p: Project, ref: PinRef): void {
  const place = p.parts.find((part) => part.id === ref.partId)?.schematic;
  if (!place?.noConnect) return;
  place.noConnect = place.noConnect.filter((pin) => pin !== ref.pinId);
  if (!place.noConnect.length) delete place.noConnect;
}

function noConnect(p: Project, cmd: Extract<NetCommand, { type: 'schematic.noConnect' }>, lookup: ModuleLookup): Result {
  if (!Array.isArray(cmd.pins) || !cmd.pins.length) throw new Error('No pins given.');
  for (const ref of cmd.pins) {
    checkPin(p, lookup, ref);
    const net = cmd.on && p.nets.find((item) => item.nodes.some((node) => samePin(node, ref)));
    if (net) throw new Error(`${ref.partId}.${ref.pinId} is connected (net ${net.name}): disconnect it before flagging it as not connected.`);
  }
  for (const ref of cmd.pins) {
    if (!cmd.on) { clearNoConnect(p, ref); continue; }
    const part = partOf(p, ref.partId);
    part.schematic ??= { x: 60, y: 40 };
    part.schematic.noConnect = [...new Set([...(part.schematic.noConnect ?? []), ref.pinId])].sort();
  }
  return { [cmd.on ? 'flagged' : 'cleared']: cmd.pins.map((ref) => `${ref.partId}.${ref.pinId}`) };
}

function labels(p: Project, cmd: Extract<NetCommand, { type: 'schematic.labels' }>): Result {
  const net = findNet(p, cmd.net);
  if (typeof cmd.labels !== 'boolean') throw new Error('labels is true (a label at each pin) or false (wires).');
  setDrawnAsLabels(p, net.id, cmd.labels);
  return { netId: net.id, net: net.name, drawnAs: cmd.labels ? 'labels' : 'wires' };
}

function drawWires(p: Project, cmd: Extract<NetCommand, { type: 'schematic.wires.set' }>): Result {
  const net = findNet(p, cmd.net);
  const wires = cmd.wires === null ? [] : validateSchematicWires(net, cmd.wires);
  if (wires.length) p.schematicWires = { ...p.schematicWires, [net.id]: wires };
  else if (p.schematicWires) {
    delete p.schematicWires[net.id];
    if (!Object.keys(p.schematicWires).length) delete p.schematicWires;
  }
  return { netId: net.id, net: net.name, drawn: wires.length ? 'by hand' : 'automatically', wires: wires.length };
}

export function applyNetCommand(p: Project, cmd: NetCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'net.connect':
      return connect(p, cmd, lookup);
    case 'net.disconnect':
      return disconnect(p, cmd, lookup);
    case 'net.remove':
      return remove(p, cmd);
    case 'net.rename':
      return rename(p, cmd);
    case 'schematic.arrange':
      return arrange(p, lookup, cmd.boardId, cmd.sheetId);
    case 'schematic.move':
      return move(p, cmd, lookup);
    case 'schematic.wires.set':
      return drawWires(p, cmd);
    case 'schematic.shift':
      return shift(p, cmd, lookup);
    case 'schematic.noConnect':
      return noConnect(p, cmd, lookup);
    case 'schematic.labels':
      return labels(p, cmd);
  }
}
