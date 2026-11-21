import { boundsSize, geometryBounds } from '@core/geometry';
import { PART_GROUPS } from '@core/groups';
import type { ModuleDef, PartGroup, PartInstance, Project } from '@core/types';
import type { DetailsTab } from '@/state/store';

/**
 * What the Details panel shows of a thing (brief 129), worked out apart from how it is drawn:
 * which tabs a part has, and the few numbers that are told as words.
 */

/**
 * The tabs a part's details have, in order — only those that say something about this part.
 * `editing`: the window that edits the part by itself (brief 175), where a made part also has its shape.
 */
export function partTabs(part: Pick<PartInstance, 'route'>, def: Pick<ModuleDef, 'manufacturing' | 'pins' | 'programmable' | 'board'>, editing = false): DetailsTab[] {
  return [
    'overview',
    // A circuit board has no shape to design here: its PCB makes it (brief 181).
    ...(editing && def.manufacturing && !def.board ? (['design'] as const) : []),
    // A made part says how it is made; a bought one has its data sheet.
    def.manufacturing ? 'making' : 'specs',
    ...(def.pins?.length ? (['wiring'] as const) : []),
    ...(def.programmable ? (['program'] as const) : []),
    // A wire has no place of its own: it runs where its route is tied.
    ...(part.route ? [] : (['placement'] as const)),
  ];
}

/** The tab to show: the one looked at last when this thing has it, else its first. */
export const tabShown = (tabs: DetailsTab[], asked: DetailsTab): DetailsTab => (tabs.includes(asked) ? asked : tabs[0]);

/** Geometry belongs to the shared project design. Boards and routed wires have their own editors. */
export function partDesignTarget(project: Pick<Project, 'customModules'>, part: Pick<PartInstance, 'moduleId' | 'route'>): { design: string } | null {
  if (part.route) return null;
  const def = project.customModules.find((module) => module.id === part.moduleId);
  return def && !def.board ? { design: def.id } : null;
}

export const massText = (g: number): string => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g * 10) / 10} g`);

/** A part of a whole, as a person reads it: "12 %", "1.5 %", "under 0.1 %". */
export function shareText(part: number, whole: number): string {
  if (!(whole > 0) || !(part > 0)) return '';
  const pct = (part / whole) * 100;
  return pct < 0.1 ? 'under 0.1 %' : `${pct >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10} %`;
}

/** The overall size of a module in its own frame, mm to a tenth: the kernel's measure when there is one. */
export function sizeOf(def: Pick<ModuleDef, 'geometry' | 'solid'>): [number, number, number] {
  const size = boundsSize(def.solid?.derived?.bounds ?? geometryBounds(def.geometry));
  return [size[0], size[1], size[2]].map((n) => Math.round(n * 10) / 10) as [number, number, number];
}

/** A specification's name and unit apart: "stall torque (kg·cm)" → the name, and the unit to put after the value. */
export function specParts(label: string): { name: string; unit: string } {
  const m = /^(.*) \(([^()]+)\)$/.exec(label);
  return m ? { name: m[1], unit: m[2] } : { name: label, unit: '' };
}

/** Parts counted by standard group, in the groups' own order; a group with none is left out. */
export function groupCounts<T>(parts: T[], groupOf: (part: T) => PartGroup): { group: PartGroup; count: number }[] {
  const counts = new Map<PartGroup, number>();
  for (const part of parts) counts.set(groupOf(part), (counts.get(groupOf(part)) ?? 0) + 1);
  return PART_GROUPS.filter((g) => counts.has(g)).map((group) => ({ group, count: counts.get(group)! }));
}

/** What a connection carries, told by the pins on it: ground when one of them is a ground pin, power when one supplies or takes supply, else a signal. */
export type NetKind = 'ground' | 'power' | 'signal';
export const NET_KIND_LABEL: Record<NetKind, string> = { ground: 'Ground', power: 'Power', signal: 'Signal' };
export function netKind(pinKinds: (string | undefined)[]): NetKind {
  if (pinKinds.includes('ground')) return 'ground';
  return pinKinds.some((kind) => kind === 'power_in' || kind === 'power_out') ? 'power' : 'signal';
}

/** Where a value stands on a joint's travel, 0 … 1. */
export const travelShare = (min: number, max: number, value: number): number => (max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0);
