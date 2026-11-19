import { boardById, projectBoards } from './boards';
import { electricalRole, partsForElectricalRole, type ElectricalRole } from './electricalRole';
import { validateSchematicImageDataUrl } from './schematicAppearanceImage';
import type { Category, ModuleDef, ModuleLookup, PartInstance, Project } from './types';

export { MAX_SCHEMATIC_IMAGE_BYTES, MAX_SCHEMATIC_IMAGE_DIMENSION } from './schematicAppearanceImage';
/** The kinds of hardware an electrical part can be shown as — its avatar on the schematic and its icon in the robot's outline (brief 193). */
export const SCHEMATIC_AVATAR_ICONS = ['board', 'module', 'sensor', 'camera', 'component', 'power', 'radio', 'display', 'motor', 'dc-motor', 'bldc', 'stepper', 'servo', 'battery'] as const;
export type SchematicAvatarIcon = typeof SCHEMATIC_AVATAR_ICONS[number];
export const SCHEMATIC_APPEARANCE_GROUPS = ['boards', 'actuators', 'batteries', 'modules'] as const;
export type SchematicAppearanceGroup = typeof SCHEMATIC_APPEARANCE_GROUPS[number];
export interface SchematicAppearance {
  icon?: SchematicAvatarIcon;
  color?: string;
  imageDataUrl?: string | null;
  /** A part's friendly title on its symbol, beside its picture ("ESP32 controller"); the part's own name when absent. Parts only. */
  title?: string;
}
export const MAX_SCHEMATIC_TITLE = 48;
export type SchematicAppearanceTarget = { kind: 'board' | 'part' | 'group'; id: string };
export type ResolvedSchematicAppearance = SchematicAppearance & { icon: SchematicAvatarIcon };

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export const isSchematicAppearanceGroup = (value: unknown): value is SchematicAppearanceGroup => SCHEMATIC_APPEARANCE_GROUPS.includes(value as SchematicAppearanceGroup);

export function validateSchematicAppearance(value: unknown): SchematicAppearance {
  if (!record(value) || Object.keys(value).some((key) => !['icon', 'color', 'imageDataUrl', 'title'].includes(key))) throw new Error('Schematic appearance accepts only icon, color, imageDataUrl and title.');
  const appearance: SchematicAppearance = {};
  if (value.icon !== undefined) {
    if (!SCHEMATIC_AVATAR_ICONS.includes(value.icon as SchematicAvatarIcon)) throw new Error(`Avatar icon must be one of ${SCHEMATIC_AVATAR_ICONS.join(', ')}.`);
    appearance.icon = value.icon as SchematicAvatarIcon;
  }
  if (value.color !== undefined) {
    if (typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)) throw new Error('Avatar color must be a six-digit hexadecimal color such as #3674a4.');
    appearance.color = value.color.toLowerCase();
  }
  if (value.imageDataUrl !== undefined) appearance.imageDataUrl = value.imageDataUrl === null ? null : validateSchematicImageDataUrl(value.imageDataUrl);
  if (value.title !== undefined) {
    const title = typeof value.title === 'string' ? value.title.replace(/\s+/g, ' ').trim() : '';
    // eslint-disable-next-line no-control-regex
    if (!title || title.length > MAX_SCHEMATIC_TITLE || /[\u0000-\u001f]/.test(title)) throw new Error(`A title is plain text of 1–${MAX_SCHEMATIC_TITLE} characters.`);
    appearance.title = title;
  }
  return appearance;
}

/** Kinds of module that are hardware even when nothing of them is wired here: a camera on a ribbon cable, a motor whose leads are not drawn. */
const HARDWARE: readonly Category[] = ['motor', 'controller', 'driver', 'sensor', 'power', 'comms', 'display'];

/**
 * The electrical role of a piece of hardware (brief 193): a part with pins has its own; a module of a hardware kind without pins
 * is taken as its category says — a motor an actuator, a power part with a capacity a battery, the rest a module. Nothing else.
 */
export function hardwareRole(def: ModuleDef | undefined): ElectricalRole | null {
  const role = electricalRole(def);
  if (role || !def || !HARDWARE.includes(def.category)) return role;
  return def.category === 'motor' ? 'actuator' : def.category === 'power' && typeof def.specs.capacity_mAh === 'number' ? 'battery' : 'module';
}

/** Defaults use real module metadata and external terminals, never catalog IDs. */
export function defaultSchematicIcon(def: ModuleDef | undefined): SchematicAvatarIcon {
  const role = hardwareRole(def);
  if (!def) return 'module';
  if (role === 'battery') return 'battery';
  if (role === 'actuator') {
    const type = typeof def.specs.motor_type === 'string' ? def.specs.motor_type.toLowerCase() : '';
    if (type === 'stepper' || typeof def.specs.step_angle_deg === 'number') return 'stepper';
    if (type === 'bldc' || type === 'brushless' || typeof def.specs.kv_rpm_per_V === 'number') return 'bldc';
    if (type === 'servo' || (def.pins?.some((pin) => pin.kind === 'ground') && def.pins.some((pin) => pin.kind === 'power_in') && def.pins.some((pin) => pin.functions?.includes('PWM')))) return 'servo';
    if (type === 'dc' || typeof def.specs.no_load_rpm === 'number' || typeof def.specs.encoder_ppr === 'number') return 'dc-motor';
    return 'motor';
  }
  if (def.category === 'sensor') return /camera/i.test(`${def.subcategory ?? ''} ${(def.tags ?? []).join(' ')}`) ? 'camera' : 'sensor';
  if (def.category === 'controller' || def.programmable) return 'board';
  if (role === 'component') return 'component';
  return def.category === 'power' ? 'power' : def.category === 'comms' ? 'radio' : def.category === 'display' ? 'display' : 'module';
}

const groupOfRole = (role: ElectricalRole): SchematicAppearanceGroup => (role === 'actuator' ? 'actuators' : role === 'battery' ? 'batteries' : role === 'component' ? 'boards' : 'modules');

/**
 * The kind of hardware an electrical part is, as every place shows it (brief 193): its own icon, else its group's, else what its
 * module says it is — the icon resolvedSchematicAppearance gives it, without the rest. Nothing for a part without pins.
 */
export function partKind(project: Pick<Project, 'schematicAppearance'>, lookup: ModuleLookup, part: PartInstance): SchematicAvatarIcon | null {
  const def = lookup(part.moduleId), role = hardwareRole(def);
  if (!role) return null;
  return part.schematicAppearance?.icon ?? project.schematicAppearance?.[groupOfRole(role)]?.icon ?? defaultSchematicIcon(def);
}

export function schematicAppearanceGroup(project: Project, lookup: ModuleLookup, target: SchematicAppearanceTarget): SchematicAppearanceGroup {
  if (!record(target) || typeof target.id !== 'string') throw new Error('Give an existing schematic appearance target.');
  if (target.kind === 'group') {
    if (!isSchematicAppearanceGroup(target.id)) throw new Error(`Schematic appearance group must be one of ${SCHEMATIC_APPEARANCE_GROUPS.join(', ')}.`);
    return target.id;
  }
  if (target.kind === 'board') { boardById(project, target.id); return 'boards'; }
  if (target.kind !== 'part') throw new Error('Schematic appearance target kind must be board, part or group.');
  const part = project.parts.find((part) => part.id === target.id);
  if (!part) throw new Error(`Part "${target.id}" does not exist.`);
  const role = hardwareRole(lookup(part.moduleId));
  if (!role) throw new Error(`${part.id} is not a piece of hardware — it has no electrical pins and is no motor, board, driver, sensor, supply, radio or display — and cannot have an avatar.`);
  return groupOfRole(role);
}

export function resolvedSchematicAppearance(project: Project, lookup: ModuleLookup, target: SchematicAppearanceTarget): ResolvedSchematicAppearance {
  const group = schematicAppearanceGroup(project, lookup, target);
  const part = target.kind === 'part' ? project.parts.find((part) => part.id === target.id)! : undefined;
  let defaults: ResolvedSchematicAppearance = { icon: part ? defaultSchematicIcon(lookup(part.moduleId)) : group === 'boards' ? 'board' : group === 'actuators' ? 'motor' : group === 'batteries' ? 'battery' : 'module' };
  if (target.kind === 'group' && group === 'actuators') {
    const icons = partsForElectricalRole(project, lookup, 'actuator').map((part) => defaultSchematicIcon(lookup(part.moduleId)));
    if (icons.length && icons.every((icon) => icon === icons[0])) defaults.icon = icons[0];
  }
  if (target.kind === 'group' && group === 'batteries') {
    const batteries = partsForElectricalRole(project, lookup, 'battery');
    if (batteries.length === 1) defaults = resolvedSchematicAppearance(project, lookup, { kind: 'part', id: batteries[0].id });
  }
  const own = target.kind === 'board' ? boardById(project, target.id).appearance : part?.schematicAppearance;
  return { ...defaults, ...project.schematicAppearance?.[group], ...own };
}

/** File normalization validates display data without requiring currently installed library modules. */
export function normalizeSchematicAppearance(project: Project): void {
  if (project.schematicAppearance !== undefined) {
    if (!record(project.schematicAppearance) || Object.keys(project.schematicAppearance).some((group) => !isSchematicAppearanceGroup(group))) throw new Error('Project schematic appearance accepts only boards, actuators, batteries and modules.');
    for (const group of SCHEMATIC_APPEARANCE_GROUPS) if (project.schematicAppearance[group] !== undefined) project.schematicAppearance[group] = validateSchematicAppearance(project.schematicAppearance[group]);
  }
  for (const board of projectBoards(project)) if (board.appearance !== undefined) board.appearance = validateSchematicAppearance(board.appearance);
  for (const part of project.parts) if (part.schematicAppearance !== undefined) part.schematicAppearance = validateSchematicAppearance(part.schematicAppearance);
}
