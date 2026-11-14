import { joints } from './joints';
import type { ControlLink, Project } from './types';

/**
 * Inputs linked to what the robot does (brief 37): a key of the keyboard, a button or a
 * stick of a gamepad → a motion, one motor, or "stop". Pure: what an input is called,
 * which link an input has, and what a link does in words.
 */

/** "key:KeyW" (a KeyboardEvent.code) · "pad:button:0" · "pad:axis:1-" (a stick axis and the way it is pushed). */
export const INPUT = /^(key:[A-Za-z0-9]{1,24}|pad:button:\d{1,2}|pad:axis:\d[+-])$/;
export const MAX_CONTROLS = 64;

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

/** A link by its id or by its input. */
export function controlOf(project: Project, ref: string): ControlLink {
  const found = project.controls.find((c) => c.id === ref) ?? project.controls.find((c) => c.input === ref);
  if (!found) throw new Error(`Control "${ref}" does not exist. Controls: ${project.controls.map((c) => `${c.id} (${inputName(c.input)})`).join(', ') || 'none — link one with set_control'}.`);
  return found;
}

/** What a link does, in a few words: "plays Walk forward while held". */
export function describeControl(project: Project, link: ControlLink): string {
  const { action } = link;
  if (action.kind === 'stop') return 'stops and stands';
  if (action.kind === 'motion') {
    const name = project.motions.find((m) => m.id === action.motion)?.name ?? action.motion;
    return action.mode === 'hold' ? `plays ${name} while held` : `plays ${name} once`;
  }
  const joint = joints(project).find((m) => m.id === action.mate)?.joint;
  return `moves ${joint?.name ?? action.mate} by ${action.step > 0 ? '+' : ''}${action.step}${joint?.type === 'prismatic' ? ' mm' : '°'} each press`;
}

/** Links whose motion or joint no longer exists go with it. */
export function pruneControls(project: Project): void {
  if (!project.controls.length) return;
  const motions = new Set(project.motions.map((m) => m.id));
  const mates = new Set(joints(project).map((m) => m.id));
  project.controls = project.controls.filter((c) => (c.action.kind === 'motion' ? motions.has(c.action.motion) : c.action.kind === 'joint' ? mates.has(c.action.mate) : true));
}
