import { applyAssemblyCommand, assemblyOf, type AssemblyCommand } from './commands/assemblies';
import { applyJointCommand, type JointCommand } from './commands/joints';
import { whyHeld } from './constraints';
import { AUTO_NET, attachedParts, defOf, movePart, nextAutoNetName, nextPartId, nextSeqId, partOf, pruneNets, removeParts, uniqueNetName } from './commands/shared';
import { boundsOverlap, footprintSize, geometryBounds, partWorldBounds } from './geometry';
import { solveMate } from './mate';
import { isFiniteVec3, poseMatrix, round, roundVec } from './math';
import { defaultFirmware, pinMapFileName } from './pinmap';
import { makeLookup, normalizeModule } from './project';
import { nextSchematicSlot } from './schematic';
import {
  CATEGORY_REF_PREFIX,
  type Bounds,
  type ModuleDef,
  type ModuleLookup,
  type Net,
  type PartInstance,
  type PcbSide,
  type PinRef,
  type PortRef,
  type Project,
  type Vec2,
  type Vec3,
} from './types';

/**
 * Every change to a project is one of these commands.
 * The UI and the MCP server both go through `applyCommand` — there is no other way to mutate.
 */
export type Command =
  | AssemblyCommand
  | JointCommand
  | { type: 'part.add'; moduleId: string; name?: string; position?: Vec3; rotation?: Vec3; assemblyId?: string }
  | {
      type: 'part.update';
      id: string;
      patch: { name?: string; position?: Vec3; rotation?: Vec3; schematic?: { x: number; y: number }; visible?: boolean; locked?: boolean };
      /** Parts mated onto this one always move with it; `false` is refused when there are any. */
      moveAttached?: boolean;
    }
  | { type: 'part.remove'; ids: string[] }
  | { type: 'part.duplicate'; id: string }
  | { type: 'net.connect'; pins: PinRef[]; name?: string; net?: string }
  | { type: 'net.disconnect'; pins: PinRef[] }
  | { type: 'net.remove'; net: string }
  | { type: 'net.rename'; net: string; name: string }
  | { type: 'mate.create'; a: PortRef; b: PortRef; offset?: number; flip?: boolean; angle?: number }
  | { type: 'mate.remove'; id: string }
  | { type: 'module.define'; module: unknown }
  | { type: 'module.remove'; id: string }
  | { type: 'pcb.board'; width?: number; height?: number }
  | { type: 'pcb.place'; partId: string; x: number; y: number; rotation?: number; side?: PcbSide }
  | { type: 'pcb.unplace'; partId: string }
  | { type: 'pcb.autoplace' }
  | { type: 'pcb.trace.add'; net: string; points: Vec2[]; layer?: PcbSide; width?: number }
  | { type: 'pcb.trace.remove'; ids: string[] }
  | { type: 'pcb.trace.clear'; net?: string }
  | { type: 'firmware.write'; partId: string; path: string; content: string }
  | { type: 'firmware.remove'; partId: string; path: string }
  /** Build target of a controller. Pass null to go back to the module's default / auto-detection. */
  | { type: 'firmware.config'; partId: string; fqbn?: string | null; port?: string | null }
  | { type: 'project.meta'; name?: string; description?: string };

export type CommandType = Command['type'];

export { attachedParts };

// ───────────────────────────── helpers ─────────────────────────────

/** A clear spot on the ground plane near the origin, with the part resting on z = 0. */
function freeSpot(p: Project, lookup: ModuleLookup, def: ModuleDef, rotation: Vec3): Vec3 {
  const local = geometryBounds(def.geometry, poseMatrix([0, 0, 0], rotation));
  const cx = (local.min[0] + local.max[0]) / 2;
  const cy = (local.min[1] + local.max[1]) / 2;
  const occupied: Bounds[] = [];
  for (const part of p.parts) {
    const d = lookup(part.moduleId);
    if (d) occupied.push(partWorldBounds(d, part));
  }
  const gap = 10;
  const step = 20;
  const fits = (x: number, y: number): boolean => {
    const b: Bounds = {
      min: [local.min[0] + x - gap, local.min[1] + y - gap, -1e6],
      max: [local.max[0] + x + gap, local.max[1] + y + gap, 1e6],
    };
    return !occupied.some((o) => boundsOverlap(b, o));
  };
  for (let r = 0; r <= 80; r++) {
    for (let iy = -r; iy <= r; iy++) {
      for (let ix = -r; ix <= r; ix++) {
        if (Math.max(Math.abs(ix), Math.abs(iy)) !== r) continue;
        const x = ix * step - cx;
        const y = -iy * step - cy;
        if (fits(x, y)) return roundVec([x, y, -local.min[2]]);
      }
    }
  }
  return roundVec([-cx, -cy, -local.min[2]]);
}

function checkPin(p: Project, lookup: ModuleLookup, ref: PinRef): void {
  const part = partOf(p, ref.partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.pins?.some((x) => x.id === ref.pinId)) {
    const pins = def.pins?.map((x) => x.id).join(', ') || 'none (this part has no electrical pins)';
    throw new Error(`Pin "${ref.partId}.${ref.pinId}" does not exist. Pins of ${ref.partId}: ${pins}.`);
  }
}

function portDef(p: Project, lookup: ModuleLookup, ref: PortRef) {
  const part = partOf(p, ref.partId);
  const def = defOf(lookup, part.moduleId);
  const port = def.ports?.find((x) => x.id === ref.portId);
  if (!port) {
    const ports = def.ports?.map((x) => `${x.id} (${x.kind})`).join(', ') || 'none (this part has no mechanical ports)';
    throw new Error(`Port "${ref.partId}.${ref.portId}" does not exist. Ports of ${ref.partId}: ${ports}.`);
  }
  return { part, port };
}

function findNet(p: Project, idOrName: string): Net {
  const net = p.nets.find((n) => n.id === idOrName) ?? p.nets.find((n) => n.name === idOrName);
  if (!net) throw new Error(`Net "${idOrName}" does not exist. Nets: ${p.nets.map((n) => n.name).join(', ') || 'none'}.`);
  return net;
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

const samePin = (a: PinRef, b: PinRef) => a.partId === b.partId && a.pinId === b.pinId;

function checkFirmwarePath(path: string, def: ModuleDef): string {
  const clean = path.trim().replace(/\\/g, '/');
  if (!/^[A-Za-z0-9_\-./]{1,120}$/.test(clean) || clean.startsWith('/') || clean.split('/').some((s) => s === '..' || s === '')) {
    throw new Error(`Invalid file path "${path}". Use a relative path such as "main.ino" or "lib/motor.h".`);
  }
  if (clean === pinMapFileName(def)) throw new Error(`"${clean}" is generated from the schematic and cannot be written. Change the wiring instead.`);
  return clean;
}

// ───────────────────────────── applyCommand ─────────────────────────────

export interface CommandOutcome {
  project: Project;
  result: Record<string, unknown>;
}

/**
 * Pure: returns a new project and a small result object. Throws an Error with an
 * actionable message when the command is invalid; the input project is never modified.
 */
export function applyCommand(project: Project, cmd: Command, library: ModuleLookup): CommandOutcome {
  const p: Project = structuredClone(project);
  let lookup = makeLookup(p, library);
  let result: Record<string, unknown> = {};

  switch (cmd.type) {
    case 'part.add': {
      const def = defOf(lookup, cmd.moduleId);
      if (cmd.position !== undefined && !isFiniteVec3(cmd.position)) throw new Error('position must be [x, y, z] in mm.');
      if (cmd.rotation !== undefined && !isFiniteVec3(cmd.rotation)) throw new Error('rotation must be [rx, ry, rz] in degrees.');
      const rotation: Vec3 = cmd.rotation ?? [0, 0, 0];
      if (cmd.assemblyId !== undefined) assemblyOf(p, cmd.assemblyId);
      const id = nextPartId(p, def.refPrefix ?? CATEGORY_REF_PREFIX[def.category]);
      const part: PartInstance = {
        id,
        moduleId: def.id,
        name: cmd.name?.trim() || def.name,
        ...(cmd.assemblyId ? { assemblyId: cmd.assemblyId } : {}),
        position: cmd.position ? roundVec(cmd.position) : freeSpot(p, lookup, def, rotation),
        rotation: roundVec(rotation),
      };
      if (def.pins?.length) part.schematic = nextSchematicSlot(p, lookup, def);
      p.parts.push(part);
      if (def.programmable) {
        const file = defaultFirmware(part, def);
        p.firmware.push({ partId: id, ...file });
      }
      result = { id, moduleId: def.id, position: part.position, rotation: part.rotation };
      break;
    }

    case 'part.update': {
      const part = partOf(p, cmd.id);
      const { patch } = cmd;
      if (patch.name !== undefined) {
        if (!patch.name.trim()) throw new Error('Part name cannot be empty.');
        part.name = patch.name.trim();
      }
      if (patch.position !== undefined && !isFiniteVec3(patch.position)) throw new Error('position must be [x, y, z] in mm.');
      if (patch.rotation !== undefined && !isFiniteVec3(patch.rotation)) throw new Error('rotation must be [rx, ry, rz] in degrees.');
      if (patch.position !== undefined || patch.rotation !== undefined) {
        // Mates hold: a mounted part moves with what it is mounted on, and what is mounted on it moves with it.
        const held = whyHeld(p, part.id);
        if (held) throw new Error(held);
        if (cmd.moveAttached === false && attachedParts(p, part.id).length) {
          throw new Error(`${part.id} has parts mated onto it (${attachedParts(p, part.id).slice(0, 6).join(', ')}…); they move with it. Remove their mates first to leave them behind.`);
        }
        movePart(p, part, patch.position ?? part.position, patch.rotation ?? part.rotation, true);
      }
      if (patch.schematic !== undefined) part.schematic = { x: round(patch.schematic.x, 1), y: round(patch.schematic.y, 1) };
      if (patch.visible !== undefined) part.visible = patch.visible;
      if (patch.locked !== undefined) part.locked = patch.locked;
      result = { id: part.id, position: part.position, rotation: part.rotation };
      break;
    }

    case 'part.remove': {
      if (!cmd.ids.length) throw new Error('No part ids given.');
      for (const id of cmd.ids) partOf(p, id);
      removeParts(p, cmd.ids);
      result = { removed: cmd.ids };
      break;
    }

    case 'part.duplicate': {
      const src = partOf(p, cmd.id);
      const def = defOf(lookup, src.moduleId);
      const id = nextPartId(p, def.refPrefix ?? CATEGORY_REF_PREFIX[def.category]);
      const b = partWorldBounds(def, src);
      const copy: PartInstance = {
        id,
        moduleId: src.moduleId,
        name: src.name,
        ...(src.assemblyId ? { assemblyId: src.assemblyId } : {}),
        position: roundVec([src.position[0] + (b.max[0] - b.min[0]) + 10, src.position[1], src.position[2]]),
        rotation: src.rotation,
      };
      if (def.pins?.length) copy.schematic = nextSchematicSlot(p, lookup, def);
      p.parts.push(copy);
      if (def.programmable) p.firmware.push({ partId: id, ...defaultFirmware(copy, def) });
      result = { id, position: copy.position };
      break;
    }

    case 'net.connect': {
      const refs: PinRef[] = [];
      for (const r of cmd.pins) if (!refs.some((x) => samePin(x, r))) refs.push({ partId: r.partId, pinId: r.pinId });
      refs.forEach((r) => checkPin(p, lookup, r));
      const target = cmd.net !== undefined ? findNet(p, cmd.net) : undefined;
      if (!target && refs.length < 2) throw new Error('Give at least two pins to connect, or name an existing net to add a single pin to it.');
      if (!refs.length) throw new Error('No pins given.');
      const touched = p.nets.filter((n) => n !== target && n.nodes.some((nd) => refs.some((r) => samePin(r, nd))));
      let net = target ?? touched.shift();
      if (!net) {
        net = { id: nextSeqId(p.nets, 'N'), name: '', nodes: [] };
        p.nets.push(net);
      }
      for (const other of touched) {
        if (other === net) continue;
        for (const nd of other.nodes) if (!net.nodes.some((x) => samePin(x, nd))) net.nodes.push(nd);
        if ((!net.name || AUTO_NET.test(net.name)) && other.name && !AUTO_NET.test(other.name)) net.name = other.name;
        for (const t of p.pcb.traces) if (t.netId === other.id) t.netId = net.id;
        p.nets = p.nets.filter((n) => n !== other);
      }
      for (const r of refs) if (!net.nodes.some((x) => samePin(x, r))) net.nodes.push(r);
      if (cmd.name) net.name = uniqueNetName(p, cmd.name, net.id);
      else if (!net.name || AUTO_NET.test(net.name)) net.name = suggestNetName(p, lookup, net);
      result = { net: net.name, netId: net.id, pins: net.nodes.map((nd) => `${nd.partId}.${nd.pinId}`) };
      break;
    }

    case 'net.disconnect': {
      if (!cmd.pins.length) throw new Error('No pins given.');
      const removed: string[] = [];
      for (const r of cmd.pins) {
        checkPin(p, lookup, r);
        for (const n of p.nets) {
          const before = n.nodes.length;
          n.nodes = n.nodes.filter((nd) => !samePin(nd, r));
          if (n.nodes.length !== before) removed.push(`${r.partId}.${r.pinId}`);
        }
      }
      pruneNets(p);
      result = { disconnected: removed };
      break;
    }

    case 'net.remove': {
      const net = findNet(p, cmd.net);
      p.nets = p.nets.filter((n) => n !== net);
      pruneNets(p);
      result = { removed: net.name };
      break;
    }

    case 'net.rename': {
      const net = findNet(p, cmd.net);
      net.name = uniqueNetName(p, cmd.name, net.id);
      result = { netId: net.id, net: net.name };
      break;
    }

    case 'mate.create': {
      if (cmd.a.partId === cmd.b.partId) throw new Error('A part cannot be mated to itself.');
      const a = portDef(p, lookup, cmd.a);
      const b = portDef(p, lookup, cmd.b);
      if (attachedParts(p, cmd.b.partId).includes(cmd.a.partId)) {
        throw new Error(`${cmd.a.partId} is already attached to ${cmd.b.partId}; mating ${cmd.b.partId} onto it would create a loop. Swap a and b, or remove the existing mate.`);
      }
      const offset = cmd.offset ?? 0;
      const flip = cmd.flip ?? false;
      const angle = cmd.angle ?? 0;
      if (![offset, angle].every(Number.isFinite)) throw new Error('offset and angle must be numbers.');
      const pose = solveMate(a.part, a.port, b.part, b.port, { offset, flip, angle });
      movePart(p, b.part, pose.position, pose.rotation, true);
      p.mates = p.mates.filter((m) => !(m.b.partId === cmd.b.partId && m.b.portId === cmd.b.portId));
      const id = nextSeqId(p.mates, 'MT');
      p.mates.push({ id, a: { ...cmd.a }, b: { ...cmd.b }, offset, flip, angle });
      const warnings: string[] = [];
      const [da, db] = [a.port.diameter, b.port.diameter];
      if (da !== undefined && db !== undefined && Math.abs(da - db) > 0.05) {
        const fit = [a.port.kind, b.port.kind].sort().join('+');
        if (fit === 'bore+shaft' || fit === 'hole+shaft') warnings.push(`Diameters differ: ${cmd.a.partId}.${cmd.a.portId} is Ø${da} mm, ${cmd.b.partId}.${cmd.b.portId} is Ø${db} mm.`);
      }
      result = { id, moved: cmd.b.partId, position: b.part.position, rotation: b.part.rotation, alsoMoved: attachedParts(p, cmd.b.partId), warnings };
      break;
    }

    case 'mate.remove': {
      if (!p.mates.some((m) => m.id === cmd.id)) throw new Error(`Mate "${cmd.id}" does not exist. Mates: ${p.mates.map((m) => m.id).join(', ') || 'none'}.`);
      p.mates = p.mates.filter((m) => m.id !== cmd.id);
      result = { removed: cmd.id };
      break;
    }

    case 'module.define': {
      const def = normalizeModule(cmd.module, 'project');
      const lib = library(def.id);
      if (lib) throw new Error(`Module id "${def.id}" is already used by the ${lib.source ?? 'built-in'} catalog. Pick another id.`);
      const i = p.customModules.findIndex((m) => m.id === def.id);
      if (i >= 0) p.customModules[i] = def;
      else p.customModules.push(def);
      lookup = makeLookup(p, library);
      // An edited module may have lost pins or ports that are in use.
      const pinIds = new Set(def.pins?.map((x) => x.id));
      const portIds = new Set(def.ports?.map((x) => x.id));
      const users = new Set(p.parts.filter((x) => x.moduleId === def.id).map((x) => x.id));
      for (const n of p.nets) n.nodes = n.nodes.filter((nd) => !users.has(nd.partId) || pinIds.has(nd.pinId));
      p.mates = p.mates.filter((m) => (!users.has(m.a.partId) || portIds.has(m.a.portId)) && (!users.has(m.b.partId) || portIds.has(m.b.portId)));
      pruneNets(p);
      result = { id: def.id, replaced: i >= 0, usedBy: [...users] };
      break;
    }

    case 'module.remove': {
      if (!p.customModules.some((m) => m.id === cmd.id)) throw new Error(`"${cmd.id}" is not a custom module of this project.`);
      const users = p.parts.filter((x) => x.moduleId === cmd.id).map((x) => x.id);
      if (users.length) throw new Error(`Module "${cmd.id}" is used by ${users.join(', ')}. Remove those parts first.`);
      p.customModules = p.customModules.filter((m) => m.id !== cmd.id);
      result = { removed: cmd.id };
      break;
    }

    case 'pcb.board': {
      for (const k of ['width', 'height'] as const) {
        const v = cmd[k];
        if (v === undefined) continue;
        if (!Number.isFinite(v) || v < 5 || v > 1000) throw new Error(`Board ${k} must be between 5 and 1000 mm.`);
        p.pcb[k] = round(v, 2);
      }
      result = { width: p.pcb.width, height: p.pcb.height };
      break;
    }

    case 'pcb.place': {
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
      result = { partId: part.id, ...p.pcb.placements[part.id] };
      break;
    }

    case 'pcb.unplace': {
      partOf(p, cmd.partId);
      delete p.pcb.placements[cmd.partId];
      result = { partId: cmd.partId };
      break;
    }

    case 'pcb.autoplace': {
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
      result = { placed, overflow, hint: overflow ? 'Some footprints fall outside the board outline — enlarge the board or move them.' : undefined };
      break;
    }

    case 'pcb.trace.add': {
      const net = findNet(p, cmd.net);
      const ok = Array.isArray(cmd.points) && cmd.points.length >= 2 && cmd.points.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite));
      if (!ok) throw new Error('points must be at least two [x, y] positions in board mm.');
      const width = cmd.width ?? 0.5;
      if (!Number.isFinite(width) || width < 0.1 || width > 10) throw new Error('Trace width must be between 0.1 and 10 mm.');
      const id = nextSeqId(p.pcb.traces, 'TR');
      p.pcb.traces.push({ id, netId: net.id, layer: cmd.layer ?? 'top', width, points: cmd.points.map((q) => [round(q[0], 3), round(q[1], 3)]) });
      result = { id, net: net.name };
      break;
    }

    case 'pcb.trace.remove': {
      const gone = new Set(cmd.ids);
      const before = p.pcb.traces.length;
      p.pcb.traces = p.pcb.traces.filter((t) => !gone.has(t.id));
      result = { removed: before - p.pcb.traces.length };
      break;
    }

    case 'pcb.trace.clear': {
      const before = p.pcb.traces.length;
      if (cmd.net !== undefined) {
        const net = findNet(p, cmd.net);
        p.pcb.traces = p.pcb.traces.filter((t) => t.netId !== net.id);
      } else p.pcb.traces = [];
      result = { removed: before - p.pcb.traces.length };
      break;
    }

    case 'firmware.write': {
      const part = partOf(p, cmd.partId);
      const def = defOf(lookup, part.moduleId);
      if (!def.programmable) throw new Error(`${part.id} (${def.name}) is not a programmable controller.`);
      if (typeof cmd.content !== 'string') throw new Error('content must be a string.');
      if (cmd.content.length > 2_000_000) throw new Error('File is too large (limit 2 MB).');
      const path = checkFirmwarePath(cmd.path, def);
      const file = p.firmware.find((f) => f.partId === part.id && f.path === path);
      if (file) file.content = cmd.content;
      else p.firmware.push({ partId: part.id, path, content: cmd.content });
      result = { partId: part.id, path, bytes: cmd.content.length, created: !file };
      break;
    }

    case 'firmware.remove': {
      const before = p.firmware.length;
      p.firmware = p.firmware.filter((f) => !(f.partId === cmd.partId && f.path === cmd.path));
      if (p.firmware.length === before) throw new Error(`File "${cmd.path}" does not exist on ${cmd.partId}.`);
      result = { partId: cmd.partId, path: cmd.path };
      break;
    }

    case 'firmware.config': {
      const part = partOf(p, cmd.partId);
      const def = defOf(lookup, part.moduleId);
      if (!def.programmable) throw new Error(`${part.id} (${def.name}) is not a programmable controller.`);
      const build = { ...(part.build ?? {}) };
      if (cmd.fqbn !== undefined) {
        if (cmd.fqbn === null || cmd.fqbn.trim() === '') delete build.fqbn;
        else {
          const fqbn = cmd.fqbn.trim();
          if (!/^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+(:[A-Za-z0-9_.=,-]+)?$/.test(fqbn)) {
            throw new Error(`"${fqbn}" is not a valid board name. Use PACKAGE:ARCH:BOARD[:options], e.g. arduino:avr:nano:cpu=atmega328old.`);
          }
          build.fqbn = fqbn;
        }
      }
      if (cmd.port !== undefined) {
        if (cmd.port === null || cmd.port.trim() === '') delete build.port;
        else {
          const port = cmd.port.trim();
          if (!/^[A-Za-z0-9_./:-]{1,120}$/.test(port)) throw new Error(`"${port}" is not a valid port name (expected something like COM4 or /dev/ttyUSB0).`);
          build.port = port;
        }
      }
      if (Object.keys(build).length) part.build = build;
      else delete part.build;
      result = { partId: part.id, fqbn: build.fqbn ?? def.programmable.fqbn ?? null, port: build.port ?? null };
      break;
    }

    case 'project.meta': {
      if (cmd.name !== undefined) {
        if (!cmd.name.trim()) throw new Error('Project name cannot be empty.');
        p.name = cmd.name.trim();
      }
      if (cmd.description !== undefined) p.description = cmd.description;
      result = { name: p.name };
      break;
    }

    case 'assembly.create':
    case 'assembly.update':
    case 'assembly.assign':
    case 'assembly.transform':
    case 'assembly.duplicate':
    case 'assembly.remove':
      result = applyAssemblyCommand(p, cmd, lookup);
      break;

    case 'joint.define':
    case 'joint.move':
      result = applyJointCommand(p, cmd, lookup);
      break;

    default: {
      const never: never = cmd;
      throw new Error(`Unknown command: ${JSON.stringify(never)}`);
    }
  }

  p.updatedAt = new Date().toISOString();
  return { project: p, result };
}
