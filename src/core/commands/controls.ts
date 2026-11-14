import { INPUT, MAX_CONTROLS, controlOf, describeControl, inputName } from '../controls';
import { jointOf, jointUnit } from '../joints';
import { motionOf } from '../motion';
import type { ControlAction, ControlLink, Project } from '../types';
import { nextSeqId } from './shared';

/** What an input is to do, as it is given: the motion or joint by id or by name. */
export type ControlActionInput = { kind: 'motion'; motion: string; mode?: 'hold' | 'once' } | { kind: 'joint'; joint: string; step: number } | { kind: 'stop' };

/** Commands on input links: a key, a button or a stick → what the robot does. */
export type ControlCommand =
  /** Link an input (replacing the link that input had). */
  | { type: 'control.set'; input: string; label?: string; action: ControlActionInput }
  | { type: 'control.remove'; control: string };

type Result = Record<string, unknown>;

/** The action, checked: its motion or joint resolved to an id, its step inside the joint's travel. */
function action(p: Project, given: ControlActionInput): ControlAction {
  if (given?.kind === 'stop') return { kind: 'stop' };
  if (given?.kind === 'motion') {
    const motion = motionOf(p, given.motion);
    if (!motion.keyframes.length) throw new Error(`Motion ${motion.name} has no keyframes yet: there is nothing for an input to play.`);
    // A motion that repeats is held; one that ends by itself is played once.
    const mode = given.mode ?? (motion.loop ? 'hold' : 'once');
    if (mode !== 'hold' && mode !== 'once') throw new Error('mode is "hold" (plays while the input is held) or "once" (plays once for each press).');
    return { kind: 'motion', motion: motion.id, mode };
  }
  if (given?.kind === 'joint') {
    const mate = jointOf(p, given.joint);
    const { min, max, name } = mate.joint;
    if (!Number.isFinite(given.step) || given.step === 0 || Math.abs(given.step) > max - min) throw new Error(`step is how far joint ${name} moves for each press: not 0, and no more than its travel of ${max - min}${jointUnit(mate.joint)}.`);
    return { kind: 'joint', mate: mate.id, step: Math.round(given.step * 100) / 100 };
  }
  throw new Error('action.kind is "motion" (with motion), "joint" (with joint and step) or "stop".');
}

const summary = (p: Project, c: ControlLink): Result => ({ id: c.id, input: c.input, reads: inputName(c.input), ...(c.label ? { label: c.label } : {}), does: describeControl(p, c) });

function set(p: Project, cmd: Extract<ControlCommand, { type: 'control.set' }>): Result {
  if (typeof cmd.input !== 'string' || !INPUT.test(cmd.input)) throw new Error('input is "key:<KeyboardEvent.code>" (e.g. key:KeyW, key:Space, key:ArrowUp), "pad:button:<0–15>" or "pad:axis:<0–3><+ or ->" (e.g. pad:axis:1- is the left stick pushed up).');
  const existing = p.controls.find((c) => c.input === cmd.input);
  if (!existing && p.controls.length >= MAX_CONTROLS) throw new Error(`A robot holds at most ${MAX_CONTROLS} input links.`);
  const link: ControlLink = existing ?? { id: nextSeqId(p.controls, 'IN'), input: cmd.input, action: { kind: 'stop' } };
  link.action = action(p, cmd.action);
  const label = cmd.label?.trim().slice(0, 24);
  if (label) link.label = label;
  else if (cmd.label !== undefined) delete link.label;
  if (!existing) p.controls.push(link);
  return summary(p, link);
}

function remove(p: Project, cmd: Extract<ControlCommand, { type: 'control.remove' }>): Result {
  const link = controlOf(p, cmd.control);
  p.controls = p.controls.filter((c) => c !== link);
  return { removed: link.id, input: link.input };
}

export function applyControlCommand(p: Project, cmd: ControlCommand): Result {
  switch (cmd.type) {
    case 'control.set':
      return set(p, cmd);
    case 'control.remove':
      return remove(p, cmd);
  }
}
