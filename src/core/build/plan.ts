import { buildBom } from '../checks';
import { moduleGroup } from '../groups';
import { stepText, stockText } from '../making';
import { ratsnest } from '../pcb';
import { isRouted } from '../routes';
import type { ManufacturingProcess, ModuleLookup, PartGroup, Project } from '../types';
import { wireFacts, wireFrame } from '../wires';
import { programItems, type ProgramItem } from './program';

/**
 * Everything it takes to build the robot (brief 94), read from the design: the parts to
 * make, the circuit board to order, the parts to buy and the controllers to program. The
 * window, the agents and the export all read this one plan.
 */

export type BuildStepId = 'make' | 'board' | 'buy' | 'program';
export const BUILD_STEPS: BuildStepId[] = ['make', 'board', 'buy', 'program'];

/** STL and STEP are the solid; DXF is the outline a sheet part is cut by; PDF is its drawing. */
export type MakeFormat = 'stl' | 'step' | 'dxf' | 'pdf';

export interface MakeItem {
  moduleId: string;
  name: string;
  quantity: number;
  refs: string[];
  /** How it is made, a line for each step of its route, then what else its designer wrote for the maker. */
  note?: string;
  /** What it is cut from, in words. */
  stock?: string;
  mass_g?: number;
  /** The formats it is written in, the one its process works from first; empty when it has no exact solid. */
  formats: MakeFormat[];
  /** Its file name without the extension: the part and how many it takes ("tibia_x6"). */
  file: string;
}

/** The made parts of one process and material: what a workshop is handed together. */
export interface MakeGroup {
  process: ManufacturingProcess;
  material?: string;
  items: MakeItem[];
  /** The first sentence every part's note starts with — how all of them are printed — said once for the group. */
  recipe?: string;
  pieces: number;
  /** Material all its pieces take together, when the masses are known. */
  mass_g: number;
}

export interface BuyLine {
  moduleId: string;
  name: string;
  group: PartGroup;
  quantity: number;
  refs: string[];
  manufacturer?: string;
  standard?: string;
}

/** A kind of wire as a cut list: how many pieces, each one's length. */
export interface WireCut {
  moduleId: string;
  name: string;
  refs: string[];
  lengths_mm: number[];
  total_mm: number;
}

export interface BoardFacts {
  width: number;
  height: number;
  /** Parts on the board, and connections still open on it. */
  placed: number;
  open: number;
  traces: number;
  vias: number;
}

export interface BuildPlan {
  robot: string;
  /** The robot's name as a file name: what the build folder and its files are called after. */
  slug: string;
  make: MakeGroup[];
  /** Null when nothing is placed on the board. */
  board: BoardFacts | null;
  buy: BuyLine[];
  wires: WireCut[];
  program: ProgramItem[];
}

/** "PETG, 0.2 mm layers, 40 % infill." — up to the first full stop that ends a sentence (not the one in "0.2"). */
const firstSentence = (note?: string): string | undefined => note?.match(/^.*?\.(?=\s|$)/)?.[0];

/** A made part's note without the recipe its group says once. */
export const ownNote = (item: MakeItem, group: MakeGroup): string | undefined => (group.recipe && item.note?.startsWith(group.recipe) ? item.note.slice(group.recipe.length).trim() || undefined : item.note);

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/**
 * STL is what a slicer prints from; STEP, the exact solid, is what CNC, cutting and other CAD work from; a laser cuts by
 * the DXF outline. Every part has its drawing — but a circuit board, which is made from its fabrication files (step 2).
 */
function formatsFor(process: ManufacturingProcess): MakeFormat[] {
  if (process === 'pcb') return ['step'];
  return process === '3d-print' ? ['stl', 'step', 'pdf'] : process === 'laser-cut' ? ['dxf', 'step', 'pdf'] : ['step', 'pdf'];
}

/** The order the groups are bought in: what the robot is, then what holds it together. */
const GROUP_ORDER: PartGroup[] = ['electronics', 'motion', 'structure', 'cover', 'wiring'];
const PROCESS_ORDER: ManufacturingProcess[] = ['3d-print', 'cnc', 'laser-cut', 'sheet-metal', 'other'];
/** A process not in that list (one added later) comes after the ones it names, before "other". */
const processRank = (p: ManufacturingProcess) => (p === 'other' ? PROCESS_ORDER.length : PROCESS_ORDER.includes(p) ? PROCESS_ORDER.indexOf(p) : PROCESS_ORDER.length - 0.5);

export function buildPlan(project: Project, lookup: ModuleLookup): BuildPlan {
  const bom = buildBom(project, lookup);
  const make = new Map<string, MakeGroup>();
  const buy: BuyLine[] = [];
  const wireKinds = new Set<string>();

  for (const line of bom) {
    const def = lookup(line.moduleId);
    if (line.sourcing === 'make' && line.manufacturing) {
      const { process, material, stock, steps } = line.manufacturing;
      const note = [...(steps ?? []).map(stepText), ...(line.manufacturing.note ? [line.manufacturing.note] : [])].join('\n');
      const key = `${process}|${material ?? ''}`;
      const group = make.get(key) ?? { process, ...(material ? { material } : {}), items: [], pieces: 0, mass_g: 0 };
      group.items.push({
        moduleId: line.moduleId,
        name: line.name,
        quantity: line.quantity,
        refs: line.refs,
        ...(note ? { note } : {}),
        ...(stock ? { stock: stockText(stock) } : {}),
        ...(line.mass_g !== undefined ? { mass_g: line.mass_g } : {}),
        formats: def?.solid ? formatsFor(process) : [],
        file: `${slug(line.name)}_x${line.quantity}`,
      });
      group.pieces += line.quantity;
      group.mass_g += (line.mass_g ?? 0) * line.quantity;
      make.set(key, group);
    } else if (moduleGroup(def) === 'wiring') wireKinds.add(line.moduleId);
    else {
      buy.push({
        moduleId: line.moduleId,
        name: line.name,
        group: moduleGroup(def),
        quantity: line.quantity,
        refs: line.refs,
        ...(def?.manufacturer ? { manufacturer: def.manufacturer } : {}),
        ...(def?.standard ? { standard: def.standard } : {}),
      });
    }
  }

  const groups = [...make.values()].sort((a, b) => processRank(a.process) - processRank(b.process) || b.pieces - a.pieces);
  for (const g of groups) {
    g.items.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
    g.mass_g = Math.round(g.mass_g * 10) / 10;
    const lead = firstSentence(g.items[0].note);
    if (g.items.length > 1 && lead && g.items.every((i) => firstSentence(i.note) === lead)) g.recipe = lead;
  }
  buy.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || b.quantity - a.quantity || a.name.localeCompare(b.name));

  return {
    robot: project.name,
    slug: slug(project.name),
    make: groups,
    board: boardFacts(project, lookup),
    buy,
    wires: wireCuts(project, lookup, wireKinds),
    program: programItems(project, lookup),
  };
}

function boardFacts(project: Project, lookup: ModuleLookup): BoardFacts | null {
  const { pcb } = project;
  const placed = Object.keys(pcb.placements).length;
  if (!placed) return null;
  return { width: pcb.width, height: pcb.height, placed, open: ratsnest(project, lookup).length, traces: pcb.traces.length, vias: pcb.vias.length };
}

/** Wires are bought by the metre and cut: each piece as long as the wire is in the design. */
function wireCuts(project: Project, lookup: ModuleLookup, kinds: Set<string>): WireCut[] {
  const wires = project.parts.filter((p) => kinds.has(p.moduleId));
  if (!wires.length) return [];
  const frame = wireFrame(project, lookup);
  const cuts = new Map<string, WireCut>();
  for (const part of wires) {
    const cut = cuts.get(part.moduleId) ?? { moduleId: part.moduleId, name: lookup(part.moduleId)?.name ?? part.moduleId, refs: [], lengths_mm: [], total_mm: 0 };
    const length = isRouted(part) ? Math.round(wireFacts(project, lookup, part, frame).length_mm) : 0;
    cut.refs.push(part.id);
    cut.lengths_mm.push(length);
    cut.total_mm += length;
    cuts.set(part.moduleId, cut);
  }
  return [...cuts.values()].sort((a, b) => b.total_mm - a.total_mm);
}

/** "M1–M18", "B1, B3, F5 …": designators in short runs, cut off past `max` characters. */
export function refRanges(refs: string[], max = 40): string {
  const runs: string[] = [];
  const parse = (r: string) => /^([A-Za-z]+)(\d+)$/.exec(r);
  for (let i = 0; i < refs.length; ) {
    const m = parse(refs[i]);
    let j = i;
    while (m && j + 1 < refs.length) {
      const n = parse(refs[j + 1]);
      if (!n || n[1] !== m[1] || Number(n[2]) !== Number(parse(refs[j])![2]) + 1) break;
      j++;
    }
    runs.push(j > i + 1 ? `${refs[i]}–${refs[j]}` : j === i + 1 ? `${refs[i]}, ${refs[j]}` : refs[i]);
    i = j + 1;
  }
  const text = runs.join(', ');
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 12)).replace(/,[^,]*$/, '')} … ${refs.length} in all`;
}
