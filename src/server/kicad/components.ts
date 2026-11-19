import { componentId, componentModule, isComponent, KEEP_FOOTPRINT, padMatch, type ComponentSpec } from '@core/componentSpec';
import { symbolOriginAt } from '@core/schematic';
import type { Command } from '@core/commands';
import type { ModuleDef } from '@core/types';
import type { ProjectStore } from '../store';
import type { KicadLibraries } from './KicadLibraries';

/**
 * A component defined from nothing, or one of the project's own as it would be after an edit (brief 166, S3e): its footprint read
 * from KiCad's libraries, and what does not fit — a pin with no pad of its number, a pad with no pin — said in words.
 */
export async function componentFor(spec: ComponentSpec, moduleId: string | undefined, using: { store: ProjectStore; libraries: KicadLibraries }): Promise<{ module: ModuleDef; warnings: string[] }> {
  const { store, libraries } = using;
  const before = moduleId ? store.project.customModules.find((def) => def.id === moduleId) : undefined;
  if (moduleId && !before) throw new Error(store.lookup(moduleId) ? `${moduleId} is not one of this project's own components: only those are edited here.` : `There is no module ${moduleId}.`);
  if (before && !isComponent(before)) throw new Error(`${before.name} is not a board component drawn as a box of pins (a standard symbol, a module, a board or a motor is not): change it with update_module.`);
  if (spec.footprint === KEEP_FOOTPRINT && !before?.footprint) throw new Error('There is no footprint to keep: choose one, or none.');
  const warnings: string[] = [];
  let footprint: Parameters<typeof componentModule>[2];
  if (spec.footprint && spec.footprint !== KEEP_FOOTPRINT) {
    const read = await libraries.footprint(spec.footprint);
    if (typeof read === 'string') throw new Error(read);
    footprint = { id: spec.footprint, footprint: read.footprint, mount: read.mount };
    warnings.push(...read.warnings.map((warning) => `${spec.footprint}: ${warning}.`));
  }
  const id = before?.id ?? componentId(spec.name, (taken) => !!store.lookup(taken));
  const module = componentModule(spec, id, footprint, before);
  if (module.footprint) {
    const pads = [...new Set([...(footprint?.footprint.pads ?? before?.footprint?.pads ?? []).map((pad) => pad.pinId)])];
    const { bare, spare } = padMatch(spec.pins, pads);
    if (bare.length) warnings.push(`${bare.length === 1 ? 'Pin' : 'Pins'} ${bare.join(', ')} ${bare.length === 1 ? 'has' : 'have'} no pad of ${bare.length === 1 ? 'its' : 'their'} number on the footprint: on the board ${bare.length === 1 ? 'it is' : 'they are'} not soldered to anything.`);
    if (spare.length) warnings.push(`${spare.length === 1 ? 'Pad' : 'Pads'} ${spare.join(', ')} of the footprint ${spare.length === 1 ? 'has' : 'have'} no pin of ${spare.length === 1 ? 'its' : 'their'} number: left off the board. Give ${spare.length === 1 ? 'it a pin' : 'them pins'} (passive, say) to keep ${spare.length === 1 ? 'it' : 'them'}.`);
  }
  if (before) {
    const kept = new Set(module.pins!.map((pin) => pin.id));
    const lost = store.project.nets.flatMap((net) => net.nodes.filter((node) => !kept.has(node.pinId) && store.project.parts.some((part) => part.id === node.partId && part.moduleId === before.id)).map((node) => `${node.partId}.${node.pinId} (${net.name})`));
    if (lost.length) warnings.push(`Taken off their nets, their pins being gone: ${lost.join(', ')}.`);
  }
  return { module, warnings };
}

/** Where a new component's part goes: a board, a page, a point (the symbol centred there), a name. */
export interface ComponentPlace { boardId?: string; sheetId?: string; at?: { x: number; y: number }; name?: string }

/** The component defined (or changed) and, for a new one, a part of it placed: one Undo step. */
export async function saveComponent(spec: ComponentSpec, options: { moduleId?: string; place?: ComponentPlace }, using: { store: ProjectStore; libraries: KicadLibraries; run(command: Command): Record<string, unknown> }): Promise<Record<string, unknown>> {
  const { module, warnings } = await componentFor(spec, options.moduleId, using);
  const place = options.place;
  const result = using.run({
    type: 'component.define', module,
    ...(place ? { place: { ...(place.name ? { name: place.name } : {}), ...(place.boardId ? { boardId: place.boardId } : {}), ...(place.sheetId ? { schematicSheetId: place.sheetId } : {}), ...(place.at ? { schematic: symbolOriginAt(module, place.at) } : {}) } } : {}),
  });
  return { ...result, ...(warnings.length ? { warnings } : {}) };
}
