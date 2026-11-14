import type { Category, GroupView, Issue, ModuleDef, ModuleLookup, PartGroup, PartInstance, Project } from './types';

/**
 * The five standard groups every robot's parts fall into (brief 48). A group says what
 * a part is *for*; the tree of sub-assemblies says where it sits. Every part has exactly
 * one group: its own if it was given one, else its module's, else the one its category
 * implies — so a robot is always fully grouped, also one made before groups existed.
 */

export const PART_GROUPS: PartGroup[] = ['structure', 'motion', 'electronics', 'wiring', 'cover'];

/** What each group is, in the words the window and the agents are given. */
export const GROUP_INFO: Record<PartGroup, { label: string; what: string; holds: string; rule: string }> = {
  structure: {
    label: 'Structure',
    what: 'The chassis: what carries everything else',
    holds: 'body plates, frames, brackets, standoffs, extrusions, fasteners',
    rule: 'It carries load and holds other parts in place, and does not move by itself.',
  },
  motion: {
    label: 'Motion',
    what: 'What makes the robot move',
    holds: 'motors and servos with their horns, bearings, gears, belts, wheels, rails, lead screws',
    rule: 'It produces a movement or lets one happen: an actuator, or what turns, slides or rolls with it.',
  },
  electronics: {
    label: 'Electronics',
    what: 'The boards and electrical parts',
    holds: 'controllers, drivers, sensors, batteries, regulators, radios, displays, circuit boards',
    rule: 'It has pins, or is a circuit board: it computes, senses, switches or stores power.',
  },
  wiring: {
    label: 'Wires',
    what: 'What joins parts over a distance',
    holds: 'wires, leads, flat cables, hoses, hydraulic and pneumatic lines',
    rule: 'It is flexible and runs between two places. Its module says how tightly it may bend (specs.min_bend_radius_mm), so it can be simulated.',
  },
  cover: {
    label: 'Covers',
    what: 'Looks and safety, nothing structural',
    holds: 'shells, body panels, guards, bumpers, decoration',
    rule: 'It carries no load and drives nothing: taking it off leaves a robot that still works. It must never limit a joint.',
  },
};

const BY_CATEGORY: Record<Category, PartGroup> = {
  bearing: 'motion',
  motor: 'motion',
  transmission: 'motion',
  linear: 'motion',
  wheel: 'motion',
  wire: 'wiring',
  controller: 'electronics',
  driver: 'electronics',
  sensor: 'electronics',
  power: 'electronics',
  passive: 'electronics',
  connector: 'electronics',
  comms: 'electronics',
  display: 'electronics',
  fastener: 'structure',
  structure: 'structure',
  custom: 'structure',
};

export const isPartGroup = (value: unknown): value is PartGroup => PART_GROUPS.includes(value as PartGroup);

/** The group a module's parts are in unless a part says otherwise. */
export const moduleGroup = (def: ModuleDef | undefined): PartGroup => def?.group ?? (def ? BY_CATEGORY[def.category] : undefined) ?? 'structure';

/** The one group a part is in. */
export const groupOf = (part: PartInstance, def: ModuleDef | undefined): PartGroup => part.group ?? moduleGroup(def);

/** How the groups are drawn, cleaned of anything that is not a group or a way to draw one; "shown" is the default and is left out. */
export function groupViews(raw: unknown): Partial<Record<PartGroup, GroupView>> {
  const out: Partial<Record<PartGroup, GroupView>> = {};
  for (const [group, view] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    if (isPartGroup(group) && (view === 'faded' || view === 'hidden')) out[group] = view;
  }
  return out;
}

/** How many parts each group holds. */
export function groupCounts(project: Project, lookup: ModuleLookup): Record<PartGroup, number> {
  const counts = Object.fromEntries(PART_GROUPS.map((g) => [g, 0])) as Record<PartGroup, number>;
  for (const part of project.parts) counts[groupOf(part, lookup(part.moduleId))]++;
  return counts;
}

/** What is wrong with the grouping: a flexible part that does not say how flexible it is cannot be simulated later. */
export function groupIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def || groupOf(part, def) !== 'wiring' || seen.has(def.id)) continue;
    seen.add(def.id);
    const radius = Number(def.specs.min_bend_radius_mm);
    if (!(radius > 0)) issues.push({ severity: 'warning', code: 'group.flex', message: `${def.name} is a wire but does not say how tightly it may bend. Give its module specs.min_bend_radius_mm (mm), so it can be routed and simulated.`, parts: [part.id] });
  }
  return issues;
}
