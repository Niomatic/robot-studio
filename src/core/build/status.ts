import type { FirmwareState } from '../protocol';
import { SHOP_INFO, type Shop } from '../shops';
import type { Issue } from '../types';
import type { Workshop } from '../workshop';
import type { BoardPhase, BoardPlan } from './boards';
import { shopMachines, tooBig } from './machines';
import { controllersOf, type BuildPlan, type BuildStepId } from './plan';
import type { ProgramItem } from './program';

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
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''));

/**
 * Places on a board that break the fabrication rules, in words ("3", "more than 8"). Diagnostics lists the first
 * few and then one "pcb.more" line, so its count is a floor once that line is there. Open connections are not counted
 * here: they come from the ratsnest. An issue that names no board belongs to the first.
 */
export function boardProblems(issues: Issue[], boardId?: string, first = true): { count: number; text: string } {
  const mine = issues.filter((i) => i.code.startsWith('pcb.') && (boardId === undefined || (i.boardId ? i.boardId === boardId : first)));
  const listed = mine.filter((i) => i.code !== 'pcb.more' && i.severity === 'error').length;
  const more = mine.some((i) => i.code === 'pcb.more');
  return { count: listed + (more ? 1 : 0), text: more ? `more than ${listed}` : String(listed) };
}

/** What a made part still leaves unsaid, or asks of its shop that the shop cannot do: the issues that name it. */
export const makeIssues = (issues: Issue[]): Issue[] => issues.filter((i) => i.code.startsWith('make.') || i.code.startsWith('drawing.'));

function programStatus(items: ProgramItem[], firmware: FirmwareState | null): StepStatus {
  if (!items.length) return { state: 'none', summary: 'No controller', verdict: 'No controller sits on this board: nothing is programmed.' };
  const flashed = items.filter((i) => i.route === 'built-in');
  const done = flashed.filter((i) => {
    const r = firmware?.results[i.partId];
    return r?.action === 'upload' && r.ok;
  });
  const summary = plural(items.length, 'controller');
  if (!flashed.length) return { state: 'ready', summary, verdict: 'Nothing is flashed here: the files are copied onto the boards.' };
  if (done.length === flashed.length) return { state: 'ready', summary, verdict: `${list(flashed.map((i) => i.partId))} ${flashed.length === 1 ? 'is' : 'are'} programmed.` };
  const left = flashed.filter((i) => !done.includes(i));
  return { state: 'todo', summary: `${summary} · ${left.length} not programmed`, verdict: `${list(left.map((i) => i.partId))} ${left.length === 1 ? 'is' : 'are'} not programmed yet: connect ${left.length === 1 ? 'it' : 'them'} and press Program.` };
}

/** One board through its three phases: ordered, assembled, tested. */
export function boardPhases(board: BoardPlan, issues: Issue[], first = true): Record<BoardPhase, StepStatus> {
  const b = board.facts;
  const empty: StepStatus = { state: 'none', summary: 'Nothing on the board', verdict: 'Nothing is placed on this board yet. Place its parts in PCB first.' };
  const order = ((): StepStatus => {
    if (!b) return empty;
    const summary = `${b.width} × ${b.height} mm · ${plural(b.layers, 'layer')}`;
    if (!b.traces) return { state: 'todo', summary: `${summary} · not routed`, verdict: 'The board is not routed yet: route it in PCB.' };
    if (b.open) return { state: 'todo', summary: `${summary} · ${b.open} open`, verdict: `${plural(b.open, 'connection')} on the board ${b.open === 1 ? 'is' : 'are'} still open: the board would not work as it is.` };
    const problems = boardProblems(issues, board.id, first);
    if (problems.count) return { state: 'todo', summary: `${summary} · ${problems.text} problems`, verdict: `${problems.text} ${problems.count === 1 ? 'place on the board breaks' : 'places on the board break'} the fabrication rules.` };
    return { state: 'ready', summary: `${summary} · ready`, verdict: 'Routed · keeps the fabrication rules · ready to order.' };
  })();

  const assemble = ((): StepStatus => {
    if (!b) return empty;
    const count = (mount: string) => board.parts.filter((p) => p.mount === mount).reduce((n, p) => n + p.quantity, 0);
    const kinds = [count('smd') && `${count('smd')} surface-mount`, count('tht') && `${count('tht')} through-hole`, count('module') && plural(count('module'), 'module')].filter(Boolean) as string[];
    const pieces = board.parts.reduce((n, p) => n + p.quantity, 0);
    return { state: 'ready', summary: `${plural(pieces, 'part')} to solder`, verdict: `${list(kinds)} — the parts list and the positions are written for whoever solders it.` };
  })();

  const test = ((): StepStatus => {
    if (!b) return empty;
    const power = board.rails.filter((r) => r.kind === 'power');
    if (!power.length) return { state: 'none', summary: 'No supply on it', verdict: 'No supply is wired on this board yet, so there is nothing to measure.' };
    const blind = power.filter((r) => !r.at.length);
    const summary = `${plural(power.length, 'rail')} · ${plural(board.testPoints.length, 'test point')}`;
    if (blind.length) return { state: 'todo', summary, verdict: `${list(blind.map((r) => r.net))} ${blind.length === 1 ? 'has' : 'have'} no test point: ${blind.length === 1 ? 'it is' : 'they are'} measured at a pad. A test point on each rail makes the board quick to check (add_pcb_test_point).` };
    return { state: 'ready', summary, verdict: 'Every rail has a test point: the board can be checked with a multimeter before it goes into the robot.' };
  })();

  return { order, assemble, test };
}

/** The boards of the robot that have something placed on them: those that are made. */
export const madeBoards = (plan: BuildPlan): BoardPlan[] => plan.boards.filter((b) => b.facts);

/** `workshop` is this computer's machines: with it, the made parts are also held to the machine each comes off. */
export function stepStatus(step: BuildStepId, plan: BuildPlan, issues: Issue[], firmware: FirmwareState | null, workshop?: Workshop): StepStatus {
  if (step === 'buy') {
    if (!plan.buy.length && !plan.wires.length) return { state: 'none', summary: 'Nothing to buy', verdict: 'No standard part is used yet.' };
    const pieces = plan.buy.reduce((n, l) => n + l.quantity, 0);
    const metres = plan.wires.reduce((n, w) => n + w.total_mm, 0) / 1000;
    const summary = [plural(plan.buy.length, 'kind'), plural(pieces, 'piece'), ...(metres ? [`${metres.toFixed(1)} m of wire`] : [])].join(' · ');
    return { state: 'ready', summary, verdict: `${summary}.` };
  }

  if (step === 'make') {
    // A circuit board's substrate is in the parts list as a made part; it is told as its board.
    const items = plan.make.flatMap((g) => g.items).filter((i) => !i.boardId);
    const boards = madeBoards(plan);
    if (!items.length && !boards.length) return { state: 'none', summary: 'Nothing to make', verdict: 'Every part of this robot is bought, and nothing is placed on a circuit board: there is nothing to make.' };
    const pieces = items.reduce((n, i) => n + i.quantity, 0);
    const summary = [items.length && `${plural(items.length, 'custom part')} · ${plural(pieces, 'piece')}`, boards.length && plural(boards.length, 'board')].filter(Boolean).join(' · ');
    const missing = items.filter((i) => !i.formats.length);
    if (missing.length) return { state: 'todo', summary, verdict: `${list(missing.map((i) => i.name))} ${missing.length === 1 ? 'has' : 'have'} no exact geometry, so no file can be written for ${missing.length === 1 ? 'it' : 'them'}.` };
    const unsaid = makeIssues(issues);
    if (unsaid.length) return { state: 'todo', summary: `${summary} · ${plural(unsaid.length, 'thing')} unsaid`, verdict: `${plural(unsaid.length, 'thing')} about how these parts are made ${unsaid.length === 1 ? 'is' : 'are'} not said yet, or cannot be made as designed: a workshop would have to ask.` };
    const large = workshop ? tooBig(shopMachines(plan.make, workshop)) : [];
    if (large.length) return { state: 'todo', summary: `${summary} · ${large.length} too large`, verdict: `${list(large.map((l) => l.part))} ${large.length === 1 ? 'does' : 'do'} not fit ${list([...new Set(large.map((l) => l.machine))])}: make ${large.length === 1 ? 'it' : 'them'} in pieces, or on a larger machine.` };
    const orders = boards.map((b) => boardPhases(b, issues, b === plan.boards[0]).order);
    const waiting = boards.filter((_, i) => orders[i].state === 'todo');
    if (waiting.length) return { state: 'todo', summary: `${summary} · ${waiting.length === 1 ? 'board' : `${waiting.length} boards`} not ready`, verdict: boards.length === 1 ? orders[0].verdict : `${list(waiting.map((b) => b.name))} ${waiting.length === 1 ? 'is' : 'are'} not ready to order yet.` };
    const printed = plan.make.filter((g) => g.shop === '3d-print' && g.material && g.mass_g > 0);
    const material = printed.length ? ` · about ${printed.map((g) => `${grams(g.mass_g)} of ${g.material}`).join(' and ')}` : '';
    const parts = items.length ? `Every made part has its files and says how it is made${material}` : '';
    const ready = boards.length ? `${boards.length === 1 ? 'the board is' : 'the boards are'} ready to order` : '';
    const sentence = [parts, ready].filter(Boolean).join(', and ');
    return { state: 'ready', summary, verdict: `${sentence[0].toUpperCase()}${sentence.slice(1)}.` };
  }

  if (step === 'program') {
    const all = controllersOf(plan);
    if (!all.length) return { state: 'none', summary: 'No controller', verdict: 'The robot has no controller yet: nothing is programmed.' };
    return programStatus(all, firmware);
  }

  if (step === 'assemble') {
    const { stages, steps } = plan.assembly;
    if (!stages.length) return { state: 'none', summary: 'Nothing to assemble', verdict: 'The robot has no parts yet.' };
    const subs = stages.reduce((n, s) => n + (s.id === 'robot' ? 0 : s.count), 0);
    const outline = subs ? plural(subs, 'sub-assembly', 'sub-assemblies') : 'one assembly';
    if (!steps.length) return { state: 'todo', summary: `${outline} · steps not written`, verdict: 'The order below is what the sub-assemblies give; nobody has written the steps yet. Ask the agent that designs the robot for them (set_assembly_steps).' };
    return { state: 'ready', summary: `${plural(steps.length, 'step')} · ${outline}`, verdict: `${plural(steps.length, 'step')} written by its designer, with the parts each one fits.` };
  }

  const apps = plan.apps.flatMap((g) => g.apps);
  if (!apps.length) return { state: 'none', summary: 'None yet', verdict: 'Nothing has been made for this robot yet beyond its design.' };
  const buttons = apps.reduce((n, e) => n + e.actions.length, 0);
  return { state: 'ready', summary: `${apps.length} made for this robot`, verdict: `${apps.length === 1 ? 'One app or tool' : `${apps.length} apps and tools`} made for this robot, kept in the project · ${plural(buttons, 'button')}.` };
}

/** The heading of a group of made parts: "3D printing · PETG". */
export const makeGroupTitle = (shop: Shop, material?: string): string => `${SHOP_INFO[shop].label}${material ? ` · ${material}` : ''}`;
