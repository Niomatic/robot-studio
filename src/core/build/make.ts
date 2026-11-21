import { designTolerances } from '../drawing/featureThreads';
import { parseThread } from '../drawing/thread';
import { MAKING_OP, bendFacts, describeRef, stockText } from '../making';
import { inferMakingGuide, type MakingGuideRef } from '../makingGuides';
import { outlineUnavailable } from '../makingProcesses';
import { PRINT_DOWN, printFacts } from '../printing';
import { SHOPS, shopOf, type Shop } from '../shops';
import type { BomLine, FeatureTolerance, MakingOp, MakingStep, ManufacturingProcess, ModuleDef, PrintSettings, ToleranceClass } from '../types';

/**
 * What is made (brief 174): the parts designed for the robot, by the shop each goes to and its material — every
 * part with its route step by step — and, across all of them, the work done at the bench after the machines.
 */

/**
 * The files a made part is handed to its maker in, by what makes it (brief 211): a print's mesh (STL, 3MF), the exact
 * solid a CAM program or any CAD reads (STEP), the outline a laser cuts (DXF, SVG), the drawing a workshop makes and
 * checks it by (PDF, and DXF for a CAD program) — and for a circuit board the files a board house and an assembler take.
 */
export type MakeFormat = 'stl' | '3mf' | 'step' | 'dxf' | 'svg' | 'pdf' | 'drawing-dxf' | 'gerber' | 'odb' | 'ipc2581' | 'netlist' | 'kicad' | 'assembly';

/** What a format is, as the window and agents say it, and the end of its file name. */
export interface MakeFormatInfo {
  name: string;
  what: string;
  /** What the file name ends with, after the part's name: ".stl", "-drawing.pdf", "-gerbers.zip". */
  ext: string;
  /** Written from what: the solid, the drawing, its outline, or the board's design. */
  from: 'solid' | 'drawing' | 'outline' | 'board';
}

export const MAKE_FORMATS: Record<MakeFormat, MakeFormatInfo> = {
  stl: { name: 'STL', what: 'A mesh for any slicer', ext: '.stl', from: 'solid' },
  '3mf': { name: '3MF', what: 'The mesh in millimetres, laid on the bed as it is printed — what PrusaSlicer, OrcaSlicer and Cura open first', ext: '.3mf', from: 'solid' },
  step: { name: 'STEP', what: 'The exact solid, for CAM (milling, turning) and any CAD program', ext: '.step', from: 'solid' },
  dxf: { name: 'DXF outline', what: 'The outline a laser or a water jet cuts by, 1 : 1', ext: '.dxf', from: 'outline' },
  svg: { name: 'SVG outline', what: 'The same outline for LightBurn, Glowforge and the laser services that take SVG, 1 : 1', ext: '.svg', from: 'outline' },
  pdf: { name: 'Drawing · PDF', what: 'Views, every size, holes, tolerances and how it is made — to make it or check it by hand, and to print', ext: '-drawing.pdf', from: 'drawing' },
  'drawing-dxf': { name: 'Drawing · DXF', what: 'The same drawing for a CAD or CAM program (AutoCAD, Fusion, FreeCAD)', ext: '-drawing.dxf', from: 'drawing' },
  gerber: { name: 'Gerber + drill', what: 'Every copper, mask, silkscreen and outline layer (Gerber) and the drill files (Excellon) in one zip — what every board house takes', ext: '-gerbers.zip', from: 'board' },
  odb: { name: 'ODB++', what: 'The whole board in one file, for houses and assemblers that ask for it', ext: '-odb.zip', from: 'board' },
  ipc2581: { name: 'IPC-2581', what: 'The open standard of the whole board: layers, stack, drills, nets and parts in one file', ext: '-ipc2581.xml', from: 'board' },
  netlist: { name: 'IPC-D-356 netlist', what: 'Every net and the pads it joins, for the bare-board electrical test a house runs', ext: '-netlist.d356', from: 'board' },
  kicad: { name: 'KiCad project', what: 'The board as a KiCad project — Altium Designer opens it with its Import Wizard (KiCad importer)', ext: '-kicad.zip', from: 'board' },
  assembly: { name: 'Assembly files', what: 'The parts list (BOM) and where each part sits (pick and place) for an assembly house, and a page that shows what goes where, to solder it by hand', ext: '-assembly.zip', from: 'board' },
};

/** The formats of a circuit board: written from its design, with the board in the make step of the build. */
export const BOARD_FORMATS: MakeFormat[] = ['gerber', 'odb', 'ipc2581', 'netlist', 'kicad', 'assembly'];

/** One step of a part's route, ready to show: what kind of work, on what, and what the designer said of it. */
export interface MakeStepLine {
  op: MakingOp;
  label: string;
  /** The holes or shafts it works on, in words: "hole Ø8, hole Ø3". */
  on?: string;
  /** The step that prints the part: the face on the bed, then its numbers — "0.2 mm layers", "4 walls". */
  facts?: string[];
  note?: string;
  guide?: MakingGuideRef;
}

export interface MakeItem {
  moduleId: string;
  name: string;
  quantity: number;
  refs: string[];
  /** How it is made, a line for each step of its route, then what else its designer wrote for the maker. */
  note?: string;
  /** What else its designer wrote for the maker, that is no step. */
  said?: string;
  /** Its route, step by step; empty while the part does not say how it is made. */
  steps: MakeStepLine[];
  /** What it is cut from, in words. */
  stock?: string;
  /** The thickness of the sheet it is cut from, mm: which of a laser's settings for its material it is cut with. */
  sheet_mm?: number;
  mass_g?: number;
  /** Its box, mm, in its own frame: what has to fit the machine. Known once the part has an exact solid. */
  size_mm?: [number, number, number];
  /** A printed part's settings: which face lies on the bed, layers, walls, infill. */
  print?: PrintSettings;
  /** Its general tolerance (ISO 2768-1). */
  tolerance?: ToleranceClass;
  /** Its threads ("M3") and the fits on its holes and shafts ("Ø8 H7"), each once. */
  threads: string[];
  fits: string[];
  /** The formats it is written in, the one its shop works from first; empty when it has no exact solid. */
  formats: MakeFormat[];
  /** A circuit board: which board of the project it is, whose design its files are written from. */
  boardId?: string;
  /** Its file name without the extension: the part and how many it takes ("tibia_x6"). */
  file: string;
}

/** The made parts of one shop and material: what a workshop is handed together. */
export interface MakeGroup {
  shop: Shop;
  process: ManufacturingProcess;
  material?: string;
  items: MakeItem[];
  /** How all of its parts are printed, said once for the group: the print settings they share — or, where they give none as numbers, the first sentence every part's note starts with. */
  recipe?: string;
  /** The print settings every part of the group shares, each as it is written: what a part's own line leaves out. */
  shared?: string[];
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
  guide?: MakingGuideRef;
}

/** "PETG, 0.2 mm layers, 40 % infill." — up to the first full stop that ends a sentence (not the one in "0.2"). */
const firstSentence = (note?: string): string | undefined => note?.match(/^.*?\.(?=\s|$)/)?.[0];

/** A step as a line of text, without the settings its group has already said. */
export const stepLine = (s: MakeStepLine, said: string[] = []): string => [`${s.label}${s.on ? ` ${s.on}` : ''}`, (s.facts ?? []).filter((f) => !said.includes(f)).join(' · '), s.note].filter(Boolean).join(' — ');

/** A made part's note without what its group says once. */
export function ownNote(item: MakeItem, group: MakeGroup): string | undefined {
  if (group.shared) return [...item.steps.map((s) => stepLine(s, group.shared)), ...(item.said ? [item.said] : [])].join('\n') || undefined;
  return group.recipe && item.note?.startsWith(group.recipe) ? item.note.slice(group.recipe.length).trim() || undefined : item.note;
}

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/**
 * The files each process is made from, the one its maker works from first (brief 211). A print: its mesh — STL, 3MF laid on
 * the bed — then the solid and the drawing to check it by. A machined part: the exact solid a CAM program cuts from, its
 * drawing on paper and as DXF. A laser: the outline, as DXF and SVG, and the drawing (no solid: a laser cuts a 2D path). A
 * bent sheet: the solid (a laser service unfolds it) and the drawing. A circuit board: the files a board house and an
 * assembler take — never a solid, which makes no board.
 */
export function formatsFor(process: ManufacturingProcess, outlineSupported = true): MakeFormat[] {
  if (process === 'pcb') return BOARD_FORMATS;
  if (process === '3d-print') return ['stl', '3mf', 'step', 'pdf'];
  if (process === 'laser-cut' && outlineSupported) return ['dxf', 'svg', 'pdf', 'drawing-dxf'];
  return ['step', 'pdf', 'drawing-dxf'];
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
    const tools = on.filter((t) => t.thread).map((t) => {
      const name = t.thread!;
      if (t.feature === 'shaft') return `${name} die`;
      try {
        return `${name} tap · tap drill Ø${parseThread(name).tap_drill}`;
      } catch {
        return `${name} tap`;
      }
    });
    return once(tools).join(', ') || undefined;
  }
  if (step.op === 'ream' || step.op === 'bore') {
    const sized = step.on ? on.filter((t) => t.fit) : [];
    const tool = step.op === 'ream' ? 'reamer' : 'boring tool';
    return once(sized.map((t) => `${tool} Ø${t.diameter} ${t.fit}`)).join(', ') || undefined;
  }
  if (step.op === 'drill' && step.on) return once(step.on.map((r) => `drill Ø${r.diameter}`)).join(', ');
  return undefined;
}

function itemOf(line: BomLine, def: ModuleDef | undefined, tolerances: FeatureTolerance[]): MakeItem {
  const made = line.manufacturing!;
  const steps = made.steps ?? [];
  // A print's numbers are read with the step that prints it: what a workshop without the studio still needs on paper.
  const facts = made.print ? [...(made.print.down ? [PRINT_DOWN[made.print.down]] : []), ...printFacts(made.print)] : [];
  const lines: MakeStepLine[] = steps.map((s) => {
    const stepFacts = s.op === 'print' ? facts : bendFacts(s.bend);
    const guide = inferMakingGuide(s);
    return {
      op: s.op, label: MAKING_OP[s.op].label,
      ...(s.on ? { on: s.on.map(describeRef).join(', ') } : {}),
      ...(stepFacts.length ? { facts: stepFacts } : {}),
      ...(s.note ? { note: s.note } : {}),
      ...(guide ? { guide } : {}),
    };
  });
  const note = [...lines.map((s) => stepLine(s)), ...(made.note ? [made.note] : [])].join('\n');
  const bounds = def?.solid?.derived?.bounds;
  return {
    moduleId: line.moduleId,
    name: line.name,
    quantity: line.quantity,
    refs: line.refs,
    ...(note ? { note } : {}),
    ...(made.note ? { said: made.note } : {}),
    steps: lines,
    ...(made.stock ? { stock: stockText(made.stock) } : {}),
    ...(made.stock?.form === 'sheet' && made.stock.size[0] > 0 ? { sheet_mm: made.stock.size[0] } : {}),
    ...(line.mass_g !== undefined ? { mass_g: line.mass_g } : {}),
    ...(bounds ? { size_mm: bounds.max.map((n, i) => round2(n - bounds.min[i])) as [number, number, number] } : {}),
    ...(made.print ? { print: made.print } : {}),
    ...(made.tolerance ? { tolerance: made.tolerance } : {}),
    threads: once(tolerances.filter((t) => t.thread).map((t) => t.thread!)),
    fits: once(tolerances.filter((t) => t.fit).map((t) => `Ø${t.diameter} ${t.fit}`)),
    formats: def?.board ? BOARD_FORMATS : def?.solid ? formatsFor(made.process, !outlineUnavailable(made)) : [],
    ...(def?.board ? { boardId: def.board.id } : {}),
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
    const def = lookup(line.moduleId);
    const tolerances = def ? designTolerances(def) : made.tolerances ?? [];
    const item = itemOf(line, def, tolerances);
    group.items.push(item);
    group.pieces += line.quantity;
    group.mass_g += (line.mass_g ?? 0) * line.quantity;
    groups.set(key, group);
    // Whatever follows the step that gives the part its shape is done at the bench (or in a second setup).
    const steps = made.steps ?? [];
    for (let i = 1; i < steps.length; i++) {
      const step = steps[i];
      const what = [step.on?.map(describeRef).join(', '), bendFacts(step.bend).join(', '), step.note].filter(Boolean).join(' — ');
      const tool = toolOf(step, tolerances);
      const { guide } = item.steps[i];
      bench.push({ op: step.op, shop, moduleId: line.moduleId, part: line.name, quantity: line.quantity, what, ...(tool ? { tool } : {}), ...(guide ? { guide } : {}) });
    }
  }

  const make = [...groups.values()].sort((a, b) => SHOPS.indexOf(a.shop) - SHOPS.indexOf(b.shop) || b.pieces - a.pieces);
  for (const g of make) {
    g.items.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
    g.mass_g = Math.round(g.mass_g * 10) / 10;
    // Parts that give their print settings as numbers share the ones that are the same for all; the face on the bed is each part's own.
    const numbers = g.items.map((i) => (i.print ? printFacts(i.print) : []));
    const shared = g.items.length > 1 ? numbers[0].filter((fact) => numbers.every((own) => own.includes(fact))) : [];
    const lead = firstSentence(g.items[0].note);
    if (shared.length) {
      g.shared = shared;
      g.recipe = shared.join(' · ');
    } else if (g.items.length > 1 && lead && g.items.every((i) => firstSentence(i.note) === lead)) g.recipe = lead;
  }
  const ops = Object.keys(MAKING_OP) as MakingOp[];
  bench.sort((a, b) => ops.indexOf(a.op) - ops.indexOf(b.op) || a.part.localeCompare(b.part));
  return { make, bench };
}

/** The tools the bench work takes, each once: taps with their drills, reamers, drills. */
export const benchTools = (bench: BenchLine[]): string[] => once(bench.flatMap((b) => (b.tool ? b.tool.split(', ') : [])));
