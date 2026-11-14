import { joints } from './joints';
import type { Connection, ConnectionKind, ControlLink, Project } from './types';

/**
 * Controls (briefs 37, 79, 80): what the robot can be told to do — play a motion, move one
 * motor, stop, or anything a controller does when it is sent a command — the key, button
 * or stick that gives a control from the window, and the connections commands reach the
 * robot by. Pure: what things are called, and what a control does in words.
 */

/** "key:KeyW" (a KeyboardEvent.code) · "pad:button:0" · "pad:axis:1-" (a stick axis and the way it is pushed). */
export const INPUT = /^(key:[A-Za-z0-9]{1,24}|pad:button:\d{1,2}|pad:axis:\d[+-])$/;
export const MAX_CONTROLS = 64;
export const MAX_CONNECTIONS = 16;

/** The kinds of connection, as the window and the agents are given them. */
export const CONNECTION_KINDS: Record<ConnectionKind, string> = {
  wifi: 'Wi-Fi',
  bluetooth: 'Bluetooth',
  usb: 'USB cable',
  internet: 'Internet (through a server)',
  radio: 'Radio link',
  other: 'Other',
};

const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
const AXES: Record<string, string> = { '0-': 'Left stick left', '0+': 'Left stick right', '1-': 'Left stick up', '1+': 'Left stick down', '2-': 'Right stick left', '2+': 'Right stick right', '3-': 'Right stick up', '3+': 'Right stick down' };
const KEYS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter' };

/** An input the way a person reads it: "W", "Space", "Pad A", "Left stick up". */
export function inputName(input: string): string {
  const [device, kind, rest] = input.split(':');
  if (device === 'key') return KEYS[kind] ?? kind.replace(/^(Key|Digit)/, '');
  if (kind === 'button') return `Pad ${BUTTONS[Number(rest)] ?? `button ${rest}`}`;
  return AXES[rest] ?? `Stick axis ${rest}`;
}

export const isGamepad = (input: string): boolean => input.startsWith('pad:');

/** A control that a key, a button or a stick gives. */
export type KeyedControl = ControlLink & { input: string };
export const hasInput = (control: ControlLink): control is KeyedControl => typeof control.input === 'string';

/** A control by its id or by its input. */
export function controlOf(project: Project, ref: string): ControlLink {
  const found = project.controls.find((c) => c.id === ref) ?? project.controls.find((c) => c.input === ref);
  if (!found) throw new Error(`Control "${ref}" does not exist. Controls: ${project.controls.map((c) => `${c.id} (${controlName(project, c)})`).join(', ') || 'none — make one with set_control'}.`);
  return found;
}

/** A connection by its id or by its name. */
export function connectionOf(project: Project, ref: string): Connection {
  const all = project.connections ?? [];
  const found = all.find((c) => c.id === ref) ?? all.find((c) => c.name === ref);
  if (!found) throw new Error(`Connection "${ref}" does not exist. Connections: ${all.map((c) => `${c.id} (${c.name})`).join(', ') || 'none — make one with set_connection'}.`);
  return found;
}

/** What a control is called: its own name, or the thing it does. */
export function controlName(project: Project, control: ControlLink): string {
  if (control.label) return control.label;
  const { action } = control;
  if (action.kind === 'stop') return 'Stop';
  if (action.kind === 'motion') return project.motions.find((m) => m.id === action.motion)?.name ?? action.motion;
  if (action.kind === 'command') return action.send;
  return joints(project).find((m) => m.id === action.mate)?.joint.name ?? action.mate;
}

/** What a control does, in a few words: "plays Walk forward while held". */
export function describeControl(project: Project, link: ControlLink): string {
  const { action } = link;
  if (action.kind === 'stop') return 'stops and stands';
  if (action.kind === 'motion') {
    const name = project.motions.find((m) => m.id === action.motion)?.name ?? action.motion;
    return action.mode === 'hold' ? `plays ${name} while held` : `plays ${name} once`;
  }
  if (action.kind === 'command') {
    const board = project.parts.find((p) => p.id === action.controller)?.name ?? action.controller;
    return `sends "${action.send}" to ${board}${action.file ? `, which handles it in ${action.file}` : ''}`;
  }
  const joint = joints(project).find((m) => m.id === action.mate)?.joint;
  return `moves ${joint?.name ?? action.mate} by ${action.step > 0 ? '+' : ''}${action.step}${joint?.type === 'prismatic' ? ' mm' : '°'} each press`;
}

/** A connection in a few words: "Wi-Fi to Gait controller (ESP32)". */
export function describeConnection(project: Project, connection: Connection): string {
  const board = connection.controller && (project.parts.find((p) => p.id === connection.controller)?.name ?? connection.controller);
  return `${CONNECTION_KINDS[connection.kind]}${board ? ` to ${board}` : ''}`;
}

/** Controls whose motion, joint or controller no longer exists go with it; a connection forgets a board that is gone, a control a connection that is. */
export function pruneControls(project: Project): void {
  if (!project.controls.length && !project.connections?.length) return;
  const motions = new Set(project.motions.map((m) => m.id));
  const mates = new Set(joints(project).map((m) => m.id));
  const parts = new Set(project.parts.map((p) => p.id));
  project.controls = project.controls.filter((c) => (c.action.kind === 'motion' ? motions.has(c.action.motion) : c.action.kind === 'joint' ? mates.has(c.action.mate) : c.action.kind === 'command' ? parts.has(c.action.controller) : true));
  for (const connection of project.connections ?? []) if (connection.controller && !parts.has(connection.controller)) delete connection.controller;
  const connections = new Set((project.connections ?? []).map((c) => c.id));
  for (const control of project.controls) if (control.via && !connections.has(control.via)) delete control.via;
}
