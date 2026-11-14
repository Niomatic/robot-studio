import { normalizeTolerances } from '../drawing/tolerance';
import { normalizeModule } from '../project';
import type { FeatureTolerance, Manufacturing, ModuleLookup, Project, ToleranceClass } from '../types';
import { pruneNets } from './shared';

/** Commands on the custom modules a project carries. */
export type ModuleCommand =
  | { type: 'module.define'; module: unknown }
  | { type: 'module.remove'; id: string }
  /** How exact a made part has to be. A field left out stays as it is; null clears it; `tolerances` replaces the whole list. */
  | { type: 'module.tolerances'; id: string; tolerance?: ToleranceClass | null; ra_um?: number | null; finish?: string | null; revision?: string | null; tolerances?: FeatureTolerance[] };

type Result = Record<string, unknown>;

function define(p: Project, cmd: Extract<ModuleCommand, { type: 'module.define' }>, library: ModuleLookup): Result {
  const def = normalizeModule(cmd.module, 'project');
  const lib = library(def.id);
  if (lib) throw new Error(`Module id "${def.id}" is already used by the ${lib.source ?? 'built-in'} catalog. Pick another id.`);
  const i = p.customModules.findIndex((m) => m.id === def.id);
  // A part that is edited keeps the tolerances it was given: they name features, and the features are mostly still there.
  if (i >= 0 && def.manufacturing) def.manufacturing = { ...kept(p.customModules[i].manufacturing), ...def.manufacturing };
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

const TOLERANCE_FIELDS = ['tolerance', 'ra_um', 'finish', 'revision', 'tolerances'] as const;

/** The tolerance fields of a part's manufacturing data, and nothing else of it. */
const kept = (made: Manufacturing | undefined): Partial<Manufacturing> => Object.fromEntries(TOLERANCE_FIELDS.filter((k) => made?.[k] !== undefined).map((k) => [k, made![k]]));

function tolerances(p: Project, cmd: Extract<ModuleCommand, { type: 'module.tolerances' }>, library: ModuleLookup): Result {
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
  if (!p.customModules.some((m) => m.id === cmd.id)) throw new Error(`"${cmd.id}" is not a custom module of this project.`);
  const users = p.parts.filter((x) => x.moduleId === cmd.id).map((x) => x.id);
  if (users.length) throw new Error(`Module "${cmd.id}" is used by ${users.join(', ')}. Remove those parts first.`);
  p.customModules = p.customModules.filter((m) => m.id !== cmd.id);
  return { removed: cmd.id };
}

/** Takes the library, not the project's lookup: a custom module may not reuse the id of a catalog module. */
export function applyModuleCommand(p: Project, cmd: ModuleCommand, library: ModuleLookup): Result {
  return cmd.type === 'module.define' ? define(p, cmd, library) : cmd.type === 'module.tolerances' ? tolerances(p, cmd, library) : remove(p, cmd);
}
