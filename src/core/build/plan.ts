import { buildBom } from '../checks';
import { appGroups } from '../extensions';
import { moduleGroup } from '../groups';
import type { PurchaseDetails } from '../purchases';
import { isRouted } from '../routes';
import type { Extension, ExtensionPlatform, ModuleLookup, PartGroup, Project } from '../types';
import { wireFacts, wireFrame } from '../wires';
import { assemblyPlan, type AssemblyPlan } from './assembly';
import { boardPlans, type BoardPlan } from './boards';
import { makePlan, slug, type BenchLine, type MakeGroup } from './make';
import type { ProgramItem } from './program';

/**
 * Everything it takes to build the robot, in the order it is done (briefs 94, 174, 214), read from the design: what is
 * bought; what is made — the custom parts and the circuit boards, ordered, soldered and checked —; the controllers
 * programmed; how it all goes together; and the apps that go with it. The window, the agents and the export all read
 * this one plan.
 */

export type BuildStepId = 'buy' | 'make' | 'program' | 'assemble' | 'apps';
export const BUILD_STEPS: BuildStepId[] = ['buy', 'make', 'program', 'assemble', 'apps'];
export const STEP_TITLE: Record<BuildStepId, string> = { buy: 'Buy', make: 'Make', program: 'Program', assemble: 'Assemble', apps: 'Apps & tools' };

export interface BuyLine {
  moduleId: string;
  name: string;
  group: PartGroup;
  quantity: number;
  refs: string[];
  manufacturer?: string;
  standard?: string;
  purchase?: PurchaseDetails;
}

/** A kind of wire as a cut list: how many pieces, each one's length. */
export interface WireCut {
  moduleId: string;
  name: string;
  refs: string[];
  lengths_mm: number[];
  total_mm: number;
  /** The estimate, when present, is per metre of stock. */
  purchase?: PurchaseDetails;
}

export interface BuildPlan {
  robot: string;
  /** The robot's name as a file name: what the build folder and its files are called after. */
  slug: string;
  buy: BuyLine[];
  wires: WireCut[];
  /** The made parts by shop and material, and the work done on them after the machines. */
  make: MakeGroup[];
  bench: BenchLine[];
  boards: BoardPlan[];
  /** Controllers that sit on none of the robot's boards: bought boards that are only programmed. */
  controllers: ProgramItem[];
  assembly: AssemblyPlan;
  /** The apps and tools made for the robot, by where they run. */
  apps: { platform: ExtensionPlatform; apps: Extension[] }[];
}

/** Every controller of the robot: those on its boards, then the others. */
export const controllersOf = (plan: BuildPlan): ProgramItem[] => [...plan.boards.flatMap((b) => b.controllers), ...plan.controllers];

/** The order the groups are bought in: what the robot is, then what holds it together. */
const GROUP_ORDER: PartGroup[] = ['electronics', 'motion', 'structure', 'cover', 'wiring'];

export function buildPlan(project: Project, lookup: ModuleLookup): BuildPlan {
  const bom = buildBom(project, lookup);
  const buy: BuyLine[] = [];
  const wireKinds = new Set<string>();
  const purchases = new Map(project.purchases?.map(({ moduleId, ...details }) => [moduleId, details]));
  for (const line of bom) {
    const def = lookup(line.moduleId);
    if (line.sourcing === 'make' && line.manufacturing) continue;
    if (moduleGroup(def) === 'wiring') wireKinds.add(line.moduleId);
    else {
      const purchase = purchases.get(line.moduleId);
      buy.push({
        moduleId: line.moduleId,
        name: line.name,
        group: moduleGroup(def),
        quantity: line.quantity,
        refs: line.refs,
        ...(def?.manufacturer ? { manufacturer: def.manufacturer } : {}),
        ...(def?.standard ? { standard: def.standard } : {}),
        ...(purchase ? { purchase } : {}),
      });
    }
  }
  buy.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || b.quantity - a.quantity || a.name.localeCompare(b.name));

  return {
    robot: project.name,
    slug: slug(project.name),
    buy,
    wires: wireCuts(project, lookup, wireKinds, purchases),
    ...makePlan(bom, lookup),
    ...boardPlans(project, lookup),
    assembly: assemblyPlan(project, lookup),
    apps: appGroups(project.extensions ?? []),
  };
}

/** Wires are bought by the metre and cut: each piece as long as the wire is in the design. */
function wireCuts(project: Project, lookup: ModuleLookup, kinds: Set<string>, purchases: ReadonlyMap<string, PurchaseDetails>): WireCut[] {
  const wires = project.parts.filter((p) => kinds.has(p.moduleId));
  if (!wires.length) return [];
  const frame = wireFrame(project, lookup);
  const cuts = new Map<string, WireCut>();
  for (const part of wires) {
    const purchase = purchases.get(part.moduleId);
    const cut = cuts.get(part.moduleId) ?? { moduleId: part.moduleId, name: lookup(part.moduleId)?.name ?? part.moduleId, refs: [], lengths_mm: [], total_mm: 0, ...(purchase ? { purchase } : {}) };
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
