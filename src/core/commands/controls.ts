import { CONNECTION_KINDS, INPUT, MAX_CONNECTIONS, MAX_CONTROLS, connectionOf, controlName, controlOf, describeConnection, describeControl, inputName } from '../controls';
import { jointOf, jointUnit } from '../joints';
import { motionOf } from '../motion';
import type { Connection, ConnectionKind, ControlAction, ControlLink, ModuleLookup, Project } from '../types';
import { nextSeqId } from './shared';

/** What a control is to do, as it is given: the motion, joint or controller by id or by name. */
export type ControlActionInput =
  | { kind: 'motion'; motion: string; mode?: 'hold' | 'once' }
  | { kind: 'joint'; joint: string; step: number }
  | { kind: 'stop' }
  | { kind: 'command'; controller: string; send: string; file?: string; find?: string };

/** Commands on controls — what the robot can be told to do — and on the connections commands reach it by. */
export type ControlCommand =
  /**
   * Make or change a control. `control` names the one to change; without it, the control that `input` gives is
   * changed, or a new one is made. `input` null takes its key away, `via` null its connection.
   */
  | { type: 'control.set'; control?: string; input?: string | null; label?: string; action: ControlActionInput; via?: string | null }
  | { type: 'control.remove'; control: string }
  | { type: 'connection.set'; connection?: string; name: string; kind: ConnectionKind; controller?: string | null; note?: string }
  | { type: 'connection.remove'; connection: string };

type Result = Record<string, unknown>;

/** A board that runs a program, by its id or its name. */
function controllerOf(p: Project, lookup: ModuleLookup, ref: string): string {
  const part = p.parts.find((x) => x.id === ref) ?? p.parts.find((x) => x.name === ref);
  if (!part) throw new Error(`Controller "${ref}" does not exist.`);
  if (!lookup(part.moduleId)?.programmable) throw new Error(`${part.id} (${part.name}) runs no program: a command goes to a controller board.`);
  return part.id;
}

/** The action, checked: its motion, joint or controller resolved to an id, its step inside the joint's travel, its code where it says. */
function action(p: Project, lookup: ModuleLookup, given: ControlActionInput): ControlAction {
  if (given?.kind === 'stop') return { kind: 'stop' };
  if (given?.kind === 'motion') {
    const motion = motionOf(p, given.motion);
    if (!motion.keyframes.length) throw new Error(`Motion ${motion.name} has no keyframes yet: there is nothing for a control to play.`);
    // A motion that repeats is held; one that ends by itself is played once.
    const mode = given.mode ?? (motion.loop ? 'hold' : 'once');
    if (mode !== 'hold' && mode !== 'once') throw new Error('mode is "hold" (plays while the input is held) or "once" (plays once for each press).');
    return { kind: 'motion', motion: motion.id, mode };
  }
  if (given?.kind === 'joint') {
    const mate = jointOf(p, given.joint);
    const joint = mate.joint;
    const limit = joint.type === 'continuous' ? undefined : joint.max - joint.min;
    if (!Number.isFinite(given.step) || given.step === 0 || (limit !== undefined && Math.abs(given.step) > limit)) {
      const travel = limit === undefined ? '' : `, and no more than its travel of ${limit}${jointUnit(joint)}`;
      throw new Error(`step is how far joint ${joint.name} moves for each press: not 0${travel}.`);
    }
    return { kind: 'joint', mate: mate.id, step: Math.round(given.step * 100) / 100 };
  }
  if (given?.kind === 'command') {
    const controller = controllerOf(p, lookup, given.controller);
    const send = String(given.send ?? '').trim();
    if (!send || send.length > 120) throw new Error('send is the command the controller is given, in its own words (1–120 characters), e.g. "lamp on".');
    if (given.find !== undefined && given.file === undefined) throw new Error('find needs file: the file of the controller the text is in.');
    if (given.file !== undefined) {
      const file = p.firmware.find((f) => f.partId === controller && f.path === given.file);
      if (!file) throw new Error(`${controller} has no file "${given.file}". Its files: ${p.firmware.filter((f) => f.partId === controller).map((f) => f.path).join(', ') || 'none'}.`);
      if (given.find !== undefined && !file.content.includes(given.find)) throw new Error(`"${given.find}" is not in ${given.file}: quote a piece of the code that handles the command.`);
    }
    return { kind: 'command', controller, send, ...(given.file !== undefined ? { file: given.file } : {}), ...(given.find ? { find: given.find } : {}) };
  }
  throw new Error('action.kind is "motion" (with motion), "joint" (with joint and step), "stop", or "command" (with controller and send).');
}

const summary = (p: Project, c: ControlLink): Result => ({
  id: c.id,
  name: controlName(p, c),
  ...(c.input ? { input: c.input, reads: inputName(c.input) } : {}),
  ...(c.label ? { label: c.label } : {}),
  does: describeControl(p, c),
  ...(c.via ? { via: c.via } : {}),
});

function set(p: Project, cmd: Extract<ControlCommand, { type: 'control.set' }>, lookup: ModuleLookup): Result {
  if (cmd.input != null && (typeof cmd.input !== 'string' || !INPUT.test(cmd.input))) throw new Error('input is "key:<KeyboardEvent.code>" (e.g. key:KeyW, key:Space, key:ArrowUp), "pad:button:<0–15>" or "pad:axis:<0–3><+ or ->" (e.g. pad:axis:1- is the left stick pushed up).');
  const holder = cmd.input ? p.controls.find((c) => c.input === cmd.input) : undefined;
  const existing = cmd.control !== undefined ? controlOf(p, cmd.control) : holder;
  if (existing && holder && holder !== existing) throw new Error(`${inputName(cmd.input!)} already gives ${controlName(p, holder)} (${holder.id}): take it from there first, or pick another input.`);
  if (!existing && p.controls.length >= MAX_CONTROLS) throw new Error(`A robot holds at most ${MAX_CONTROLS} controls.`);
  const made = action(p, lookup, cmd.action);
  const via = cmd.via ? connectionOf(p, cmd.via).id : undefined;
  const link: ControlLink = existing ?? { id: nextSeqId(p.controls, 'IN'), action: made };
  link.action = made;
  if (cmd.input === null) delete link.input;
  else if (cmd.input !== undefined) link.input = cmd.input;
  const label = cmd.label?.trim().slice(0, 40);
  if (label) link.label = label;
  else if (cmd.label !== undefined) delete link.label;
  if (via) link.via = via;
  else if (cmd.via === null) delete link.via;
  if (!existing) p.controls.push(link);
  return summary(p, link);
}

function remove(p: Project, cmd: Extract<ControlCommand, { type: 'control.remove' }>): Result {
  const link = controlOf(p, cmd.control);
  p.controls = p.controls.filter((c) => c !== link);
  return { removed: link.id, ...(link.input ? { input: link.input } : {}) };
}

function connect(p: Project, cmd: Extract<ControlCommand, { type: 'connection.set' }>, lookup: ModuleLookup): Result {
  const name = String(cmd.name ?? '').trim().slice(0, 40);
  if (!name) throw new Error('A connection needs a name, e.g. "Wi-Fi" or "Phone over Bluetooth".');
  if (!(cmd.kind in CONNECTION_KINDS)) throw new Error(`kind is one of ${Object.keys(CONNECTION_KINDS).join(', ')}.`);
  const all = (p.connections ??= []);
  const existing = cmd.connection !== undefined ? connectionOf(p, cmd.connection) : all.find((c) => c.name === name);
  if (!existing && all.length >= MAX_CONNECTIONS) throw new Error(`A robot holds at most ${MAX_CONNECTIONS} connections.`);
  const connection: Connection = existing ?? { id: nextSeqId(all, 'CN'), name, kind: cmd.kind };
  connection.name = name;
  connection.kind = cmd.kind;
  if (cmd.controller) connection.controller = controllerOf(p, lookup, cmd.controller);
  else if (cmd.controller === null) delete connection.controller;
  const note = cmd.note?.trim().slice(0, 200);
  if (note) connection.note = note;
  else if (cmd.note !== undefined) delete connection.note;
  if (!existing) all.push(connection);
  return { ...connection, reads: describeConnection(p, connection) };
}

function disconnect(p: Project, cmd: Extract<ControlCommand, { type: 'connection.remove' }>): Result {
  const connection = connectionOf(p, cmd.connection);
  p.connections = (p.connections ?? []).filter((c) => c !== connection);
  return { removed: connection.id };
}

export function applyControlCommand(p: Project, cmd: ControlCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'control.set':
      return set(p, cmd, lookup);
    case 'control.remove':
      return remove(p, cmd);
    case 'connection.set':
      return connect(p, cmd, lookup);
    case 'connection.remove':
      return disconnect(p, cmd);
  }
}
