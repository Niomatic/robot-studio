import type { FirmwareState } from '../protocol';
import { PROCESS_LABEL, type Extension, type Issue } from '../types';
import type { BuildPlan, BuildStepId } from './plan';

/** Where each step stands, in words: the window's step list and an agent read the same sentences. */

export type StepState = 'ready' | 'todo' | 'none';

export interface StepStatus {
  state: StepState;
  /** A few words under the step's name. */
  summary: string;
  /** One sentence: what is true, or what is missing. */
  verdict: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);

/**
 * Places on the board that break the fabrication rules, in words ("3", "more than 8"). Diagnostics lists the first
 * few and then one "pcb.more" line, so its count is a floor once that line is there. Open connections are not counted
 * here: they come from the ratsnest.
 */
export function boardProblems(issues: Issue[]): { count: number; text: string } {
  const listed = issues.filter((i) => i.code.startsWith('pcb.') && i.code !== 'pcb.more' && i.severity === 'error').length;
  const more = issues.some((i) => i.code === 'pcb.more');
  return { count: listed + (more ? 1 : 0), text: more ? `more than ${listed}` : String(listed) };
}

export function stepStatus(step: BuildStepId, plan: BuildPlan, issues: Issue[], firmware: FirmwareState | null): StepStatus {
  if (step === 'make') {
    const items = plan.make.flatMap((g) => g.items);
    if (!items.length) return { state: 'none', summary: 'Nothing to make', verdict: 'Every part of this robot is bought: there is nothing to make.' };
    const pieces = items.reduce((n, i) => n + i.quantity, 0);
    const summary = `${plural(items.length, 'custom part')} · ${plural(pieces, 'piece')}`;
    const missing = items.filter((i) => !i.formats.length);
    if (missing.length) return { state: 'todo', summary, verdict: `${missing.map((i) => i.name).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no exact geometry, so no file can be written for ${missing.length === 1 ? 'it' : 'them'}.` };
    const printed = plan.make.filter((g) => g.process === '3d-print' && g.material && g.mass_g > 0);
    const material = printed.length ? ` · about ${printed.map((g) => `${grams(g.mass_g)} of ${g.material}`).join(' and ')}` : '';
    return { state: 'ready', summary, verdict: `Every made part has its files${material}.` };
  }

  if (step === 'board') {
    const b = plan.board;
    if (!b) return { state: 'none', summary: 'Nothing on the board', verdict: 'Nothing is placed on the circuit board yet. Place the parts in PCB first.' };
    const summary = `${b.width} × ${b.height} mm · 2 layers`;
    if (!b.traces) return { state: 'todo', summary: `${summary} · not routed`, verdict: 'The board is not routed yet: route it in PCB.' };
    if (b.open) return { state: 'todo', summary: `${summary} · ${b.open} open`, verdict: `${plural(b.open, 'connection')} on the board ${b.open === 1 ? 'is' : 'are'} still open: the board would not work as it is.` };
    const problems = boardProblems(issues);
    if (problems.count) return { state: 'todo', summary: `${summary} · ${problems.text} problems`, verdict: `${problems.text} ${problems.count === 1 ? 'place on the board breaks' : 'places on the board break'} the fabrication rules.` };
    return { state: 'ready', summary: `${summary} · ready`, verdict: 'Routed · keeps the fabrication rules · ready to order.' };
  }

  if (step === 'buy') {
    if (!plan.buy.length && !plan.wires.length) return { state: 'none', summary: 'Nothing to buy', verdict: 'No standard part is used yet.' };
    const pieces = plan.buy.reduce((n, l) => n + l.quantity, 0);
    const metres = plan.wires.reduce((n, w) => n + w.total_mm, 0) / 1000;
    const summary = [plural(plan.buy.length, 'kind'), plural(pieces, 'piece'), ...(metres ? [`${metres.toFixed(1)} m of wire`] : [])].join(' · ');
    return { state: 'ready', summary, verdict: `${summary}.` };
  }

  const items = plan.program;
  if (!items.length) return { state: 'none', summary: 'No controller', verdict: 'This robot has no controller to program.' };
  const flashed = items.filter((i) => i.route === 'built-in');
  const done = flashed.filter((i) => {
    const r = firmware?.results[i.partId];
    return r?.action === 'upload' && r.ok;
  });
  const summary = plural(items.length, 'controller');
  if (!flashed.length) return { state: 'ready', summary, verdict: 'Nothing is flashed here: the files are copied onto the boards.' };
  if (done.length === flashed.length) return { state: 'ready', summary, verdict: `${flashed.map((i) => i.partId).join(', ')} ${flashed.length === 1 ? 'is' : 'are'} programmed.` };
  const left = flashed.filter((i) => !done.includes(i));
  return { state: 'todo', summary: `${summary} · ${left.length} not programmed`, verdict: `${left.map((i) => i.partId).join(', ')} ${left.length === 1 ? 'is' : 'are'} not programmed yet: connect ${left.length === 1 ? 'it' : 'them'} and press Program.` };
}

/** The apps and tools made for this robot (its extensions, brief 133), beside the four steps: how many, in words. */
export function extensionsStatus(extensions: Extension[]): StepStatus {
  if (!extensions.length) return { state: 'none', summary: 'None yet', verdict: 'Nothing has been made for this robot yet beyond its design.' };
  const buttons = extensions.reduce((n, e) => n + e.actions.length, 0);
  return { state: 'ready', summary: `${extensions.length} made for this robot`, verdict: `${extensions.length === 1 ? 'One app or tool' : `${extensions.length} apps and tools`} made for this robot, kept in the project · ${plural(buttons, 'button')}.` };
}

/** The heading of a group of made parts: "3D print · PETG". */
export const makeGroupTitle = (process: keyof typeof PROCESS_LABEL, material?: string): string => `${PROCESS_LABEL[process]}${material ? ` · ${material}` : ''}`;
