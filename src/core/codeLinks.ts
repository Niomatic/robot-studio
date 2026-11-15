import { codeOf } from './flow';
import { controlName } from './controls';
import { pinAssignments, type PinAssignment } from './pinmap';
import type { ControlLink, ModuleLookup, Project } from './types';

/**
 * What a controller's source file is to the robot (brief 116, the robot in the code): the pins
 * it names, the motion steps that point into it, the controls that reach its board. The Code
 * place draws them beside the code; a person reading code an agent wrote sees what it moves.
 */

export interface MotionAt {
  motionId: string;
  motion: string;
  step: string;
  /** One-based line the step's code starts on. */
  line: number;
}

export interface ControlAt {
  controlId: string;
  name: string;
  /** What gives it in the window: "W", "gamepad"; empty when only a connection does. */
  input?: string;
  /** The connection it arrives by. */
  via?: string;
  /** One-based line of the code that handles it, for a command a board handles itself. */
  line?: number;
}

export interface FileLinks {
  pins: (PinAssignment & { line: number })[];
  motions: MotionAt[];
  controls: ControlAt[];
}

const lineOf = (text: string, at: number): number => text.slice(0, at).split('\n').length;

/** The first line a whole word stands on, or 0. */
function wordLine(text: string, word: string): number {
  const at = new RegExp(`\\b${word}\\b`).exec(text);
  return at ? lineOf(text, at.index) : 0;
}

/** Which controls reach this controller: commands it handles, and controls sent over a connection it listens on. */
function controlsOf(project: Project, partId: string, path: string, text: string): ControlAt[] {
  const listens = new Set((project.connections ?? []).filter((c) => c.controller === partId).map((c) => c.id));
  const out: ControlAt[] = [];
  for (const c of (project.controls ?? []) as ControlLink[]) {
    const command = c.action.kind === 'command' && c.action.controller === partId ? c.action : null;
    if (!command && !(c.via && listens.has(c.via))) continue;
    const at = command?.file === path && command.find ? text.indexOf(command.find) : -1;
    const via = c.via ? (project.connections ?? []).find((x) => x.id === c.via)?.name : undefined;
    out.push({ controlId: c.id, name: controlName(project, c), ...(c.input ? { input: c.input } : {}), ...(via ? { via } : {}), ...(at >= 0 ? { line: lineOf(text, at) } : {}) });
  }
  return out;
}

export function fileLinks(project: Project, lookup: ModuleLookup, partId: string, path: string, text: string): FileLinks {
  const pins = pinAssignments(project, lookup, partId)
    .map((p) => ({ ...p, line: wordLine(text, p.define) }))
    .filter((p) => p.line > 0);
  const motions: MotionAt[] = [];
  for (const m of project.motions) {
    for (const step of m.flow?.steps ?? []) {
      if (step.code?.partId !== partId || step.code.path !== path) continue;
      const at = codeOf(project, step, 0);
      if (at) motions.push({ motionId: m.id, motion: m.name, step: step.title, line: at.line });
    }
  }
  return { pins, motions, controls: controlsOf(project, partId, path, text) };
}
