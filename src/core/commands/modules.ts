import { normalizeModule } from '../project';
import type { ModuleLookup, Project } from '../types';
import { pruneNets } from './shared';

/** Commands on the custom modules a project carries. */
export type ModuleCommand =
  | { type: 'module.define'; module: unknown }
  | { type: 'module.remove'; id: string };

type Result = Record<string, unknown>;

function define(p: Project, cmd: Extract<ModuleCommand, { type: 'module.define' }>, library: ModuleLookup): Result {
  const def = normalizeModule(cmd.module, 'project');
  const lib = library(def.id);
  if (lib) throw new Error(`Module id "${def.id}" is already used by the ${lib.source ?? 'built-in'} catalog. Pick another id.`);
  const i = p.customModules.findIndex((m) => m.id === def.id);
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

function remove(p: Project, cmd: Extract<ModuleCommand, { type: 'module.remove' }>): Result {
  if (!p.customModules.some((m) => m.id === cmd.id)) throw new Error(`"${cmd.id}" is not a custom module of this project.`);
  const users = p.parts.filter((x) => x.moduleId === cmd.id).map((x) => x.id);
  if (users.length) throw new Error(`Module "${cmd.id}" is used by ${users.join(', ')}. Remove those parts first.`);
  p.customModules = p.customModules.filter((m) => m.id !== cmd.id);
  return { removed: cmd.id };
}

/** Takes the library, not the project's lookup: a custom module may not reuse the id of a catalog module. */
export function applyModuleCommand(p: Project, cmd: ModuleCommand, library: ModuleLookup): Result {
  return cmd.type === 'module.define' ? define(p, cmd, library) : remove(p, cmd);
}
