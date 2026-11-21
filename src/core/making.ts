import { normalizeSetup } from './drawing/setup';
import { designTolerances } from './drawing/featureThreads';
import { normalizeTolerances } from './drawing/tolerance';
import { normalizeMakingGuide } from './makingGuides';
import { manufacturingProcesses, outlineUnavailable } from './makingProcesses';
import { isFiniteVec3 } from './math';
import { normalizePrint, printText } from './printing';
import { PROCESS_LABEL, type FeatureRef, type Issue, type MakingOp, type MakingStep, type Manufacturing, type ManufacturingProcess, type ModuleLookup, type Project, type Stock, type StockForm } from './types';

/**
 * How a made part is made (brief 137): what it is cut from, and its route — the steps in
 * the order they are done, each a kind of work the software knows, with the holes it works
 * on. A workshop reads it on the drawing and in the build folder; an agent is told here
 * what a part does not say yet, so that it can complete it.
 */

/** Every kind of step, in the order a route usually has them, with what it is in a line. */
export const MAKING_OP: Record<MakingOp, { label: string; what: string }> = {
  print: { label: '3D print', what: 'built up layer by layer — its numbers (which face lies on the bed, layers, walls, infill, supports) go into "print", what else the maker has to know into the note' },
  laser: { label: 'Laser cut', what: 'cut out of a sheet (laser, water jet or router): the outline, and every hole no later step names' },
  mill: { label: 'Mill', what: 'cut on a milling machine: faces, pockets, slots, outlines' },
  turn: { label: 'Turn', what: 'cut on a lathe: round outsides, bores, faces' },
  saw: { label: 'Saw', what: 'the stock cut to length' },
  bend: { label: 'Bend', what: 'bent on a brake — say which way and the inside radius' },
  drill: { label: 'Drill', what: 'holes drilled to size' },
  ream: { label: 'Ream', what: 'holes brought to an exact size: what a fit like H7 needs' },
  bore: { label: 'Bore', what: 'a large or exact hole cut with a boring tool' },
  thread: { label: 'Thread', what: 'threads cut or formed: tap, die or thread mill' },
  countersink: { label: 'Countersink', what: 'a cone for a countersunk screw head' },
  counterbore: { label: 'Counterbore', what: 'a flat-bottomed recess for a screw head' },
  insert: { label: 'Press in', what: 'something pressed, melted or glued into the part: a bearing, a nut, a heat-set insert, a pin' },
  deburr: { label: 'Deburr', what: 'sharp edges broken' },
  finish: { label: 'Finish', what: 'a surface treatment: anodise, paint, powder coat, bead blast' },
  other: { label: 'Other', what: 'anything else, in words' },
};
export const MAKING_OPS = Object.keys(MAKING_OP) as MakingOp[];

/** The steps that give a part of a process its shape: its route starts with one of them. A process not named here may start with anything. */
const SHAPES: Partial<Record<ManufacturingProcess, MakingOp[]>> = { '3d-print': ['print'], 'laser-cut': ['laser'], 'sheet-metal': ['laser', 'other'], cnc: ['mill', 'turn', 'saw'] };
export const shapingOperations = (process: ManufacturingProcess): readonly MakingOp[] => SHAPES[process] ?? MAKING_OPS;
/** The processes that cut a part from stock, so that the stock has to be said. */
const FROM_STOCK: ManufacturingProcess[] = ['laser-cut', 'sheet-metal', 'cnc'];

/** What `size` holds for each form of stock, in mm. */
export const STOCK_FORM: Record<StockForm, { label: string; size: string[] }> = {
  sheet: { label: 'sheet', size: ['thickness'] },
  rod: { label: 'round rod', size: ['diameter'] },
  tube: { label: 'tube', size: ['outer diameter', 'wall'] },
  bar: { label: 'flat bar', size: ['width', 'height'] },
  block: { label: 'block', size: ['x', 'y', 'z'] },
};

/** Stock in a few words: "sheet 3 mm", "round rod Ø20 mm", "tube Ø20 × 2 mm", "block 60 × 40 × 20 mm (cast)". */
export function stockText(stock: Stock): string {
  const round = stock.form === 'rod' || stock.form === 'tube';
  return `${STOCK_FORM[stock.form].label} ${round ? 'Ø' : ''}${stock.size.join(' × ')} mm${stock.note ? ` (${stock.note})` : ''}`;
}

/** A round feature in a few words: "hole Ø8", "shaft Ø6 near [0, 0, 10]". */
export const describeRef = (r: FeatureRef): string => `${r.feature} Ø${r.diameter}${r.near ? ` near [${r.near.join(', ')}]` : ''}`;

export function bendFacts(bend: MakingStep['bend']): string[] {
  if (!bend) return [];
  return [bend.angle_deg === undefined ? '' : `${bend.angle_deg}° bend`, bend.inside_radius_mm === undefined ? '' : `inside R${bend.inside_radius_mm} mm`].filter(Boolean);
}

/** A step as one line: "Ream hole Ø8" or "Bend — 90° bend, inside R2 mm". */
export const stepText = (step: MakingStep): string => [`${MAKING_OP[step.op].label}${step.on ? ` ${step.on.map(describeRef).join(', ')}` : ''}`, bendFacts(step.bend).join(', '), step.note].filter(Boolean).join(' — ');

/** What a step says to its maker: its own words — and, for the step that prints the part, the print's numbers before them. */
export function stepNote(made: Manufacturing, i: number): string | undefined {
  const step = made.steps?.[i];
  const numbers = step?.op === 'print' && made.print ? printText(made.print) : '';
  return [numbers, bendFacts(step?.bend).join(', '), step?.note].filter(Boolean).join(' — ') || undefined;
}

// ───────────── validation ─────────────

const text = (v: unknown, max: number): string | undefined => (v !== undefined && v !== null && String(v).trim() ? String(v).trim().slice(0, max) : undefined);

function normalizeStock(raw: any): Stock {
  const form = STOCK_FORM[raw?.form as StockForm];
  if (!form) throw new Error(`stock.form must be one of ${Object.keys(STOCK_FORM).join(', ')}.`);
  const size = Array.isArray(raw.size) ? raw.size : typeof raw.size === 'number' ? [raw.size] : [];
  if (size.length !== form.size.length || !size.every((n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0)) throw new Error(`stock.size of a ${form.label} is [${form.size.join(', ')}] in mm.`);
  const note = text(raw.note, 80);
  return { form: raw.form, size, ...(note ? { note } : {}) };
}

function normalizeRef(raw: any, at: string): FeatureRef {
  if (raw?.feature !== 'hole' && raw?.feature !== 'shaft') throw new Error(`${at}.feature must be "hole" or "shaft".`);
  if (!Number.isFinite(raw.diameter) || !(raw.diameter > 0)) throw new Error(`${at}.diameter must be its diameter in mm, as the part is modelled.`);
  if (raw.near !== undefined && !isFiniteVec3(raw.near)) throw new Error(`${at}.near must be [x, y, z], a point on its axis in the part's own frame.`);
  return { feature: raw.feature, diameter: raw.diameter, ...(raw.near ? { near: raw.near } : {}) };
}

function normalizeStep(raw: any, i: number): MakingStep {
  const at = `steps[${i}]`;
  if (!Object.hasOwn(MAKING_OP, raw?.op)) throw new Error(`${at}.op must be one of ${MAKING_OPS.join(', ')}.`);
  const note = text(raw.note, 300);
  if (raw.on !== undefined && (!Array.isArray(raw.on) || raw.on.length > 50)) throw new Error(`${at}.on must be a list of at most 50 holes or shafts.`);
  if (raw.op === 'other' && !note) throw new Error(`${at}: a step of the kind "other" has to say in its note what is done.`);
  const bend = raw.bend === undefined ? undefined : normalizeBend(raw.bend, raw.op, at);
  const guide = raw.guide === undefined ? undefined : normalizeMakingGuide(raw.guide, raw.op, `${at}.guide`);
  return {
    op: raw.op,
    ...(note ? { note } : {}),
    ...(raw.on?.length ? { on: raw.on.map((r: unknown, k: number) => normalizeRef(r, `${at}.on[${k}]`)) } : {}),
    ...(bend && Object.keys(bend).length ? { bend } : {}),
    ...(guide ? { guide } : {}),
  };
}

function normalizeBend(raw: any, op: MakingOp, at: string): NonNullable<MakingStep['bend']> {
  if (op !== 'bend' || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${at}.bend is an object for a bend step.`);
  const { angle_deg: angle, inside_radius_mm: radius } = raw;
  if (angle !== undefined && (!Number.isFinite(angle) || angle === 0 || Math.abs(angle) >= 180)) throw new Error(`${at}.bend.angle_deg must be a nonzero angle between -180° and 180°.`);
  if (radius !== undefined && (!Number.isFinite(radius) || radius < 0)) throw new Error(`${at}.bend.inside_radius_mm must be a non-negative radius in mm.`);
  return { ...(angle === undefined ? {} : { angle_deg: angle }), ...(radius === undefined ? {} : { inside_radius_mm: radius }) };
}

/** A part's manufacturing data from untrusted input (MCP, project files), validated as a whole: absent fields stay absent. */
export function normalizeManufacturing(raw: any): Manufacturing {
  if (!Object.hasOwn(PROCESS_LABEL, raw?.process)) throw new Error(`manufacturing.process must be one of ${Object.keys(PROCESS_LABEL).join(', ')}.`);
  const process = raw.process as ManufacturingProcess;
  const out: Manufacturing = {
    process,
    ...(text(raw.material, 60) ? { material: text(raw.material, 60) } : {}),
    ...(Number.isFinite(raw.fill) && raw.fill > 0 && raw.fill <= 1 ? { fill: raw.fill } : {}),
    ...(raw.note ? { note: String(raw.note) } : {}),
    ...normalizeTolerances(raw),
  };
  const drawing = normalizeSetup(raw.drawing);
  if (drawing) out.drawing = drawing;
  if (raw.stock !== undefined && raw.stock !== null) out.stock = normalizeStock(raw.stock);
  if (raw.print !== undefined && raw.print !== null) {
    if (process !== '3d-print') throw new Error(`print holds the settings of a 3D print, and this part's process is ${PROCESS_LABEL[process]}.`);
    const print = normalizePrint(raw.print);
    if (Object.keys(print).length) out.print = print;
  }
  if (raw.steps !== undefined && raw.steps !== null) {
    if (!Array.isArray(raw.steps) || raw.steps.length > 40) throw new Error('manufacturing.steps must be a list of at most 40 steps.');
    if (raw.steps.length && process === 'pcb') throw new Error('A circuit board is made by a board house from its fabrication files (the PCB place): it has no steps of its own.');
    const steps = raw.steps.map(normalizeStep);
    const first = shapingOperations(process);
    if (steps.length && !first.includes(steps[0].op))
      throw new Error(`The route of a part whose process is ${PROCESS_LABEL[process]} starts with the step that gives it its shape — ${first.map((op) => `"${op}"`).join(' or ')} — and this one starts with "${steps[0].op}". (Another process? Say it with "process".)`);
    if (steps.length) out.steps = steps;
  }
  return out;
}

// ───────────── what a part does not say yet ─────────────

const TOOL = 'set_making';

/**
 * What a made part leaves unsaid about its making, so that whoever designs it — an agent —
 * can complete it: no material, no route, no stock for a part that is cut from stock, a
 * thread no step cuts, a sheet whose thickness is not the part's. (A step that names a hole
 * the solid does not have needs the kernel: the server's diagnostics report that.)
 */
export function makingIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  const users = new Map<string, string[]>();
  for (const part of project.parts) users.set(part.moduleId, [...(users.get(part.moduleId) ?? []), part.id]);
  for (const [moduleId, parts] of users) {
    const def = lookup(moduleId);
    const made = def?.manufacturing;
    if (!def || !made || made.process === 'pcb') continue;
    const say = (severity: Issue['severity'], code: string, message: string) => issues.push({ severity, code, message: `${def.name}: ${message}`, parts });
    if (!made.material) say('warning', 'make.no_material', `it is made (${PROCESS_LABEL[made.process]}) but does not say of what. Name its material — a real grade, e.g. "Aluminium 6061", "PETG" — with ${TOOL}.`);
    if (!made.steps?.length) say('warning', 'make.no_route', `it does not say how it is made, step by step. Give its route with ${TOOL}: the step that gives it its shape (${(SHAPES[made.process] ?? ['print', 'laser', 'mill', 'turn']).join(' / ')}), then what is done to it after — drill, ream, thread, bend, insert, deburr, finish — each with the holes it works on.`);
    if (made.process === '3d-print' && !made.print?.down) say('warning', 'make.print_face', `it is printed but does not say which face lies on the bed — what decides its strength, its supports and whether it fits the printer. Say it with ${TOOL}: print.down is the direction of the part's own frame that faces the bed ("-z" as modelled, "+z" upside down, "-x", "+x", "-y", "+y"), with its layer height, walls and infill beside it.`);
    const processes = manufacturingProcesses(made);
    if (processes.some((process) => FROM_STOCK.includes(process)) && !made.stock) say('warning', 'make.no_stock', `it is cut from stock (${processes.map((process) => PROCESS_LABEL[process]).join(', ')}) but does not say which: a sheet of what thickness, a rod, a bar, a block. Give its stock with ${TOOL}.`);

    // A laser-cut part is its sheet: as thick as its thinnest side.
    const bounds = def.solid?.derived?.bounds;
    if (made.process === 'laser-cut' && !outlineUnavailable(made) && made.stock?.form === 'sheet' && bounds) {
      const thin = Math.min(...bounds.max.map((n, i) => n - bounds.min[i]));
      if (Math.abs(thin - made.stock.size[0]) > 0.05) say('error', 'make.stock', `it is ${Math.round(thin * 100) / 100} mm thick, and its stock is a ${made.stock.size[0]} mm sheet. Model it as thick as the sheet it is cut from, or name that sheet (${TOOL}).`);
    }

    const threads = designTolerances(def).filter((t) => t.thread);
    const cut = (made.steps ?? []).filter((s) => s.op === 'thread');
    const named = (t: FeatureRef) => cut.some((s) => !s.on || s.on.some((r) => r.feature === t.feature && r.diameter === t.diameter && (!r.near || !t.near || r.near.every((n, i) => Math.abs(n - t.near![i]) < 0.05))));
    // Only once the part has a route at all: a part without one is told that first.
    const uncut = made.steps?.length ? threads.filter((t) => !named(t)) : [];
    if (uncut.length) say('warning', 'make.thread_step', `${uncut.map((t) => `${t.thread} (${describeRef(t)})`).join(', ')} ${uncut.length === 1 ? 'is a thread' : 'are threads'} no step of its route cuts. Add a "thread" step that names ${uncut.length === 1 ? 'it' : 'them'} (${TOOL}) — tapped, thread-milled, or say in its note how else the thread comes about.`);
  }
  return issues;
}
