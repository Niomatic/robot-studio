import type { ModuleLookup, PartInstance, Pcb, Project } from '@core/types';
import type { BoardNetRow } from '../boardNetModel';

/** One group of the navigator's tree (brief 156): its rows, and what heads it. */
export interface NavGroup<T> { key: string; label: string; detail?: string; tone: string; rows: T[] }

export type NetGrouping = 'kind' | 'class';
const NET_KINDS = [{ key: 'ground', label: 'Ground', tone: 'var(--net-ground, #8a94a6)' }, { key: 'power', label: 'Supplies', tone: 'var(--err)' }, { key: 'signal', label: 'Signals', tone: 'var(--accent)' }] as const;

/** What a net carries, told by its pins: ground when one is a ground pin, a supply when one gives or takes supply, else a signal. */
export function netKindOf(project: Project, lookup: ModuleLookup, netId: string): 'ground' | 'power' | 'signal' {
  const net = project.nets.find((item) => item.id === netId);
  const kinds = (net?.nodes ?? []).map((node) => { const part = project.parts.find((item) => item.id === node.partId); return part && lookup(part.moduleId)?.pins?.find((pin) => pin.id === node.pinId)?.kind; });
  if (kinds.includes('ground')) return 'ground';
  return kinds.some((kind) => kind === 'power_in' || kind === 'power_out') ? 'power' : 'signal';
}

/** The nets grouped by what they carry, or by the net class whose rules they follow. Empty groups are left out. */
export function netGroups(project: Project, lookup: ModuleLookup, rows: BoardNetRow[], by: NetGrouping): NavGroup<BoardNetRow>[] {
  if (by === 'class') {
    const classes = project.pcb.netClasses?.classes ?? [], assigned = new Map((project.pcb.netClasses?.assignments ?? []).map((entry) => [entry.netId, entry.classId]));
    const groups = classes.map((item, i): NavGroup<BoardNetRow> => ({ key: item.id, label: item.name, detail: `${item.trackWidth} mm · ${item.clearance} mm clearance`, tone: `var(--pcb-inner-${(i % 8) + 1})`, rows: rows.filter((row) => assigned.get(row.id) === item.id) }));
    groups.push({ key: 'default', label: 'Board rules', detail: 'No net class', tone: 'var(--text-3)', rows: rows.filter((row) => !assigned.has(row.id)) });
    return groups.filter((group) => group.rows.length);
  }
  const kinds = new Map(rows.map((row) => [row.id, netKindOf(project, lookup, row.id)]));
  return NET_KINDS.map((kind) => ({ key: kind.key, label: kind.label, tone: kind.tone, rows: rows.filter((row) => kinds.get(row.id) === kind.key) })).filter((group) => group.rows.length);
}

export type PartGrouping = 'kind' | 'side';
const KIND_LABEL: Record<string, string> = { controller: 'Controllers', driver: 'Drivers', sensor: 'Sensors', power: 'Power', connector: 'Connectors', passive: 'Passives', radio: 'Radio', display: 'Displays', motor: 'Motors', battery: 'Batteries' };
const KIND_ORDER = ['controller', 'driver', 'sensor', 'power', 'radio', 'display', 'connector', 'passive'];

/** The board's components grouped by kind or by the side they are mounted on. */
export function partGroups(parts: PartInstance[], pcb: Pcb, lookup: ModuleLookup, by: PartGrouping): NavGroup<PartInstance>[] {
  if (by === 'side') {
    const side = (part: PartInstance) => pcb.placements[part.id]?.side ?? 'none';
    return ([['top', 'Top side', 'var(--copper-top)'], ['bottom', 'Bottom side', 'var(--copper-bottom)'], ['none', 'Not placed', 'var(--text-3)']] as const)
      .map(([key, label, tone]) => ({ key, label, tone, rows: parts.filter((part) => side(part) === key) })).filter((group) => group.rows.length);
  }
  const category = (part: PartInstance) => lookup(part.moduleId)?.category ?? 'other';
  const keys = [...new Set(parts.map(category))].sort((a, b) => (KIND_ORDER.indexOf(a) + 1 || 99) - (KIND_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  return keys.map((key, i) => ({ key, label: KIND_LABEL[key] ?? key[0].toUpperCase() + key.slice(1), tone: `var(--pcb-inner-${(i % 8) + 1})`, rows: parts.filter((part) => category(part) === key) }));
}
