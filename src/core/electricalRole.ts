import type { ModuleDef, ModuleLookup, PartInstance, Project } from './types';

export const ELECTRICAL_ROLES = ['component', 'module', 'actuator', 'battery'] as const;
export type ElectricalRole = typeof ELECTRICAL_ROLES[number];
export const SCHEMATIC_SECTIONS = ['overview', 'boards', 'actuators', 'batteries', 'modules'] as const;
export type SchematicSection = typeof SCHEMATIC_SECTIONS[number];
/** The list pages of the schematic navigator: a group's members, or the sheets of one board. */
export const SCHEMATIC_LISTS = ['group', 'board'] as const;
export type SchematicList = typeof SCHEMATIC_LISTS[number];

/** Electrical inventory is distinct from the five mechanical groups and PCB ownership. */
export function electricalRole(def: ModuleDef | undefined): ElectricalRole | null {
  if (!def?.pins?.length) return null;
  if (def.electricalRole) return def.electricalRole;
  if (def.category === 'motor') return 'actuator';
  // Legacy battery definitions already carry capacity; regulators and supplies do not.
  if (def.category === 'power' && typeof def.specs.capacity_mAh === 'number') return 'battery';
  return def.schematicSymbol || def.category === 'passive' || def.category === 'connector' ? 'component' : 'module';
}

export function partsForElectricalRole(project: Project, lookup: ModuleLookup, role: ElectricalRole): PartInstance[] {
  return project.parts.filter((part) => electricalRole(lookup(part.moduleId)) === role);
}

export const isElectricalRole = (value: unknown): value is ElectricalRole => ELECTRICAL_ROLES.includes(value as ElectricalRole);
export const isSchematicSection = (value: unknown): value is SchematicSection => SCHEMATIC_SECTIONS.includes(value as SchematicSection);
