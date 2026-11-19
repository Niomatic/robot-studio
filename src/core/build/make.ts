import { parseThread } from '../drawing/thread';
import { MAKING_OP, describeRef, stepText, stockText } from '../making';
import { SHOPS, shopOf, type Shop } from '../shops';
import type { BomLine, FeatureTolerance, MakingOp, MakingStep, ManufacturingProcess, ModuleDef, ToleranceClass } from '../types';

/**
 * What is made (brief 174): the parts designed for the robot, by the shop each goes to and its material — every
 * part with its route step by step — and, across all of them, the work done at the bench after the machines.
 */

/** STL and STEP are the solid; DXF is the outline a sheet part is cut by; PDF is its drawing. */
export type MakeFormat = 'stl' | 'step' | 'dxf' | 'pdf';

/** One step of a part's route, ready to show: what kind of work, on what, and what the designer said of it. */
export interface MakeStepLine {
  op: MakingOp;
  label: string;
  /** The holes or shafts it works on, in words: "hole Ø8, hole Ø3". */
  on?: string;
  note?: string;
}

export interface MakeItem {
  moduleId: string;
  name: string;
  quantity: number;
  refs: string[];
  /** How it is made, a line for each step of its route, then what else its designer wrote for the maker. */
  note?: string;
  /** Its route, step by step; empty while the part does not say how it is made. */
  steps: MakeStepLine[];
  /** What it is cut from, in words. */
  stock?: string;
  mass_g?: number;
  /** Its box, mm: what has to fit the machine. Known once the part has an exact solid. */
  size_mm?: [number, number, number];
  /** Its general tolerance (ISO 2768-1). */
  tolerance?: ToleranceClass;
  /** Its threads ("M3") and the fits on its holes and shafts ("Ø8 H7"), each once. */
  threads: string[];
  fits: string[];
  /** The formats it is written in, the one its shop works from first; empty when it has no exact solid. */
  formats: MakeFormat[];
  /** Its file name without the extension: the part and how many it takes ("tibia_x6"). */
  file: string;
}

/** The made parts of one shop and material: what a workshop is handed together. */
export interface MakeGroup {
  shop: Shop;
  process: ManufacturingProcess;
  material?: string;
  items: MakeItem[];
  /** The first sentence every part's note starts with — how all of them are printed — said once for the group. */
  recipe?: string;
  pieces: number;
  /** Material all its pieces take together, when the masses are known. */
  mass_g: number;
}

/** One piece of work done on a part after the machine that shaped it: drilled, reamed, tapped, something pressed in, finished. */
export interface BenchLine {
  op: MakingOp;
  shop: Shop;
  moduleId: string;
  part: string;
  /** How many of the part there are: the work is done on each. */
  quantity: number;
  /** What it works on and what the designer said: "hole Ø3 — M3 nuts pressed in from below". */
  what: string;
  /** The tool it takes, where the design says enough to name it: "M3 tap · tap drill Ø2.5". */
  tool?: string;
}

/** "PETG, 0.2 mm layers, 40 % infill." — up to the first full stop that ends a sentence (not the one in "0.2"). */
const firstSentence = (note?: string): string | undefined => note?.match(/^.*?\.(?=\s|$)/)?.[0];

/** A made part's note without the recipe its group says once. */
export const ownNote = (item: MakeItem, group: MakeGroup): string | undefined => (group.recipe && item.note?.startsWith(group.recipe) ? item.note.slice(group.recipe.length).trim() || undefined : item.note);

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/**
 * STL is what a slicer prints from; STEP, the exact solid, is what CNC, cutting and other CAD work from; a laser cuts by
 * the DXF outline. Every part has its drawing — but a circuit board, which is made from its fabrication files (step 3).
 */
function formatsFor(process: ManufacturingProcess): MakeFormat[] {
  if (process === 'pcb') return ['step'];
  return process === '3d-print' ? ['stl', 'step', 'pdf'] : process === 'laser-cut' ? ['dxf', 'step', 'pdf'] : ['step', 'pdf'];
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const once = <T,>(list: T[]): T[] => [...new Set(list)];

/** The tolerances a step works on: the ones its features name, or every one when it names none. */
function worked(step: MakingStep, tolerances: FeatureTolerance[]): FeatureTolerance[] {
  if (!step.on) return tolerances;
  return tolerances.filter((t) => step.on!.some((r) => r.feature === t.feature && r.diameter === t.diameter));
}

/** The tool a step takes, where the design says enough to name it. */
function toolOf(step: MakingStep, tolerances: FeatureTolerance[]): string | undefined {
  const on = worked(step, tolerances);
  if (step.op === 'thread') {
    const taps = once(on.filter((t) => t.thread).map((t) => t.thread!)).map((name) => {
      try {
        return `${name} tap · tap drill Ø${parseThread(name).tap_drill}`;
      } catch {
        return `${name} tap`;
      }
    });
    return taps.join(', ') || undefined;
  }
  if (step.op === 'ream' || step.op === 'bore') {
    const sized = step.on ? on.filter((t) => t.fit) : [];
    const tool = step.op === 'ream' ? 'reamer' : 'boring tool';
    return once(sized.map((t) => `${tool} Ø${t.diameter} ${t.fit}`)).join(', ') || undefined;
  }
  if (step.op === 'drill' && step.on) return once(step.on.map((r) => `drill Ø${r.diameter}`)).join(', ');
  return undefined;
}

function itemOf(line: BomLine, def: ModuleDef | undefined): MakeItem {
  const made = line.manufacturing!;
  const steps = made.steps ?? [];
  const note = [...steps.map(stepText), ...(made.note ? [made.note] : [])].join('\n');
  const bounds = def?.solid?.derived?.bounds;
  const tolerances = made.tolerances ?? [];
  return {
    moduleId: line.moduleId,
    name: line.name,
    quantity: line.quantity,
    refs: line.refs,
    ...(note ? { note } : {}),
    steps: steps.map((s) => ({ op: s.op, label: MAKING_OP[s.op].label, ...(s.on ? { on: s.on.map(describeRef).join(', ') } : {}), ...(s.note ? { note: s.note } : {}) })),
    ...(made.stock ? { stock: stockText(made.stock) } : {}),
    ...(line.mass_g !== undefined ? { mass_g: line.mass_g } : {}),
    ...(bounds ? { size_mm: bounds.max.map((n, i) => round2(n - bounds.min[i])) as [number, number, number] } : {}),
    ...(made.tolerance ? { tolerance: made.tolerance } : {}),
    threads: once(tolerances.filter((t) => t.thread).map((t) => t.thread!)),
    fits: once(tolerances.filter((t) => t.fit).map((t) => `Ø${t.diameter} ${t.fit}`)),
    formats: def?.solid ? formatsFor(made.process) : [],
    file: `${slug(line.name)}_x${line.quantity}`,
  };
}

/** The made lines of a parts list as the groups a workshop is handed, and the bench work they need after the machines. */
export function makePlan(lines: BomLine[], lookup: (id: string) => ModuleDef | undefined): { make: MakeGroup[]; bench: BenchLine[] } {
  const groups = new Map<string, MakeGroup>();
  const bench: BenchLine[] = [];
  for (const line of lines) {
    const made = line.manufacturing;
    if (line.sourcing !== 'make' || !made) continue;
    const shop = shopOf(made);
    const key = `${shop}|${made.material ?? ''}`;
    const group = groups.get(key) ?? { shop, process: made.process, ...(made.material ? { material: made.material } : {}), items: [], pieces: 0, mass_g: 0 };
    group.items.push(itemOf(line, lookup(line.moduleId)));
    group.pieces += line.quantity;
    group.mass_g += (line.mass_g ?? 0) * line.quantity;
    groups.set(key, group);
    // Whatever follows the step that gives the part its shape is done at the bench (or in a second setup).
    for (const step of (made.steps ?? []).slice(1)) {
      const what = [step.on?.map(describeRef).join(', '), step.note].filter(Boolean).join(' — ');
      const tool = toolOf(step, made.tolerances ?? []);
      bench.push({ op: step.op, shop, moduleId: line.moduleId, part: line.name, quantity: line.quantity, what, ...(tool ? { tool } : {}) });
    }
  }

  const make = [...groups.values()].sort((a, b) => SHOPS.indexOf(a.shop) - SHOPS.indexOf(b.shop) || b.pieces - a.pieces);
  for (const g of make) {
    g.items.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
    g.mass_g = Math.round(g.mass_g * 10) / 10;
    const lead = firstSentence(g.items[0].note);
    if (g.items.length > 1 && lead && g.items.every((i) => firstSentence(i.note) === lead)) g.recipe = lead;
  }
  const ops = Object.keys(MAKING_OP) as MakingOp[];
  bench.sort((a, b) => ops.indexOf(a.op) - ops.indexOf(b.op) || a.part.localeCompare(b.part));
  return { make, bench };
}

/** The tools the bench work takes, each once: taps with their drills, reamers, drills. */
export const benchTools = (bench: BenchLine[]): string[] => once(bench.flatMap((b) => (b.tool ? b.tool.split(', ') : [])));
