import { normalizeTolerances } from '../drawing/tolerance';
import { normalizeManufacturing } from '../making';
import { normalizeModule } from '../project';
import { densityOf } from '../templates';
import type { FeatureTolerance, Manufacturing, ManufacturingProcess, ModuleLookup, Project, ToleranceClass } from '../types';
import { pruneNets } from './shared';

/** Commands on the custom modules a project carries. */
export type ModuleCommand =
  | { type: 'module.define'; module: unknown; replaceManufacturing?: boolean }
  | { type: 'module.remove'; id: string }
  /** How exact a made part has to be. A field left out stays as it is; null clears it; `tolerances` replaces the whole list. */
  | { type: 'module.tolerances'; id: string; tolerance?: ToleranceClass | null; ra_um?: number | null; finish?: string | null; revision?: string | null; tolerances?: FeatureTolerance[] }
  /** How a made part is made (brief 137): its process, material, stock and route. A field left out stays as it is; null clears it; `steps` replaces the whole route. */
  | { type: 'module.making'; id: string; process?: ManufacturingProcess; material?: string | null; fill?: number | null; note?: string | null; stock?: unknown; steps?: unknown; print?: unknown };

type Result = Record<string, unknown>;

function define(p: Project, cmd: Extract<ModuleCommand, { type: 'module.define' }>, library: ModuleLookup): Result {
  const def = normalizeModule(cmd.module, 'project');
  // A board in the robot is made from its PCB (brief 181): nobody defines one, and nobody writes over one.
  if (def.board) throw new Error('A circuit board is not defined by hand: it is made from its PCB (place_board_in_robot).');
  refuseBoard(p, def.id);
  const lib = library(def.id);
  if (lib) throw new Error(`Module id "${def.id}" is already used by the ${lib.source ?? 'built-in'} catalog. Pick another id.`);
  const i = p.customModules.findIndex((m) => m.id === def.id);
  // A part that is edited keeps the tolerances it was given: they name features, and the features are mostly still there.
  // So it keeps its stock and its route, while it is still made the same way.
  const before = i >= 0 ? p.customModules[i].manufacturing : undefined;
  if (def.manufacturing && cmd.replaceManufacturing !== true) def.manufacturing = { ...kept(before), ...(before?.process === def.manufacturing.process ? routed(before) : {}), ...def.manufacturing };
  if (i >= 0) p.customModules[i] = def;
  else p.customModules.push(def);
  // An edited module may have lost pins or ports that are in use.
  const pinIds = new Set(def.pins?.map((x) => x.id));
  const portIds = new Set(def.ports?.map((x) => x.id));
  const users = new Set(p.parts.filter((x) => x.moduleId === def.id).map((x) => x.id));
  for (const n of p.nets) n.nodes = n.nodes.filter((nd) => !users.has(nd.partId) || pinIds.has(nd.pinId));
  p.mates = p.mates.filter((m) => (!users.has(m.a.partId) || portIds.has(m.a.portId)) && (!users.has(m.b.partId) || portIds.has(m.b.portId)));
  pruneNets(p);
  return { id: def.id, replaced: i >= 0, usedBy: [...users] };
}

/** The module of a board in the robot is its PCB's, not a design of its own. */
function refuseBoard(p: Project, id: string): void {
  const board = p.customModules.find((m) => m.id === id)?.board;
  if (board) throw new Error(`"${id}" is board ${board.id} as its PCB makes it. Change the board in the PCB place (its outline, stack, holes and placements); it follows by itself.`);
}

const TOLERANCE_FIELDS = ['tolerance', 'ra_um', 'finish', 'revision', 'tolerances'] as const;

/** The tolerance fields of a part's manufacturing data and its drawing's setup (brief 211), and nothing else of it. */
const kept = (made: Manufacturing | undefined): Partial<Manufacturing> => ({ ...Object.fromEntries(TOLERANCE_FIELDS.filter((k) => made?.[k] !== undefined).map((k) => [k, made![k]])), ...(made?.drawing ? { drawing: made.drawing } : {}) });
/** What it is cut from and how it is made, where it says so. */
const routed = (made: Manufacturing): Partial<Manufacturing> => ({ ...(made.stock ? { stock: made.stock } : {}), ...(made.steps ? { steps: made.steps } : {}), ...(made.print ? { print: made.print } : {}) });

const MAKING_FIELDS = ['process', 'material', 'fill', 'note', 'stock', 'steps', 'print'] as const;

function making(p: Project, cmd: Extract<ModuleCommand, { type: 'module.making' }>, library: ModuleLookup): Result {
  refuseBoard(p, cmd.id);
  const def = p.customModules.find((m) => m.id === cmd.id);
  if (!def) throw new Error(library(cmd.id) ? `"${cmd.id}" is a catalog part: it is bought, not made here.` : `"${cmd.id}" is not a custom module of this project.`);
  if (!def.manufacturing && !cmd.process) throw new Error(`${def.name} is bought, not made. To make it here, say its process.`);
  // A template part's material is one of the template's numbers: changed here it would come back with the next edit of its shape.
  if (cmd.material !== undefined && def.parametric?.material) throw new Error(`${def.name} is made from a template, which chooses its material: change it in Parts (create_parametric_part).`);
  const next: Record<string, unknown> = { ...def.manufacturing };
  for (const k of MAKING_FIELDS) {
    if (cmd[k] === null) delete next[k];
    else if (cmd[k] !== undefined) next[k] = cmd[k];
  }
  // A part that is no longer printed has no print settings to keep.
  if (cmd.process && cmd.process !== '3d-print' && cmd.print === undefined) delete next.print;
  // Settings given one by one are laid over the ones it has: a field of them left out stays, null clears it.
  if (cmd.print && typeof cmd.print === 'object' && def.manufacturing?.print) next.print = Object.fromEntries(Object.entries({ ...def.manufacturing.print, ...(cmd.print as object) }).filter(([, v]) => v !== null));
  // Validated as a whole: a route has to start as its process says.
  def.manufacturing = normalizeManufacturing(next);
  // Its mass follows from what it is made of and how full it is.
  const density = densityOf(def.manufacturing.material);
  const volume = def.solid?.derived?.volume_mm3;
  if (volume !== undefined && density && (cmd.material !== undefined || cmd.fill !== undefined)) def.mass_g = Math.round(volume * density * (def.manufacturing.fill ?? 1) * 10) / 10;
  return { id: def.id, manufacturing: def.manufacturing, ...(def.mass_g !== undefined ? { mass_g: def.mass_g } : {}) };
}

function tolerances(p: Project, cmd: Extract<ModuleCommand, { type: 'module.tolerances' }>, library: ModuleLookup): Result {
  refuseBoard(p, cmd.id);
  const def = p.customModules.find((m) => m.id === cmd.id);
  if (!def) throw new Error(library(cmd.id) ? `"${cmd.id}" is a catalog part: it is bought, not made here, and carries no tolerances.` : `"${cmd.id}" is not a custom module of this project.`);
  if (!def.manufacturing) throw new Error(`${def.name} is bought, not made: only a part with a manufacturing process carries tolerances.`);
  const next: Record<string, unknown> = { ...def.manufacturing };
  for (const k of TOLERANCE_FIELDS) {
    if (cmd[k] === null) delete next[k];
    else if (cmd[k] !== undefined) next[k] = cmd[k];
  }
  // Validated as a whole, so that a fit is checked against the feature it now stands on.
  def.manufacturing = { ...(Object.fromEntries(Object.entries(def.manufacturing).filter(([k]) => !(TOLERANCE_FIELDS as readonly string[]).includes(k))) as Manufacturing), ...normalizeTolerances(next) };
  return { id: def.id, ...kept(def.manufacturing) };
}

function remove(p: Project, cmd: Extract<ModuleCommand, { type: 'module.remove' }>): Result {
  refuseBoard(p, cmd.id);
  if (!p.customModules.some((m) => m.id === cmd.id)) throw new Error(`"${cmd.id}" is not a custom module of this project.`);
  const users = p.parts.filter((x) => x.moduleId === cmd.id).map((x) => x.id);
  if (users.length) throw new Error(`Module "${cmd.id}" is used by ${users.join(', ')}. Remove those parts first.`);
  p.customModules = p.customModules.filter((m) => m.id !== cmd.id);
  return { removed: cmd.id };
}

/** Takes the library, not the project's lookup: a custom module may not reuse the id of a catalog module. */
export function applyModuleCommand(p: Project, cmd: ModuleCommand, library: ModuleLookup): Result {
  return cmd.type === 'module.define' ? define(p, cmd, library) : cmd.type === 'module.tolerances' ? tolerances(p, cmd, library) : cmd.type === 'module.making' ? making(p, cmd, library) : remove(p, cmd);
}
