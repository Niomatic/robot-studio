import { COMPUTE_INTERFACE_LABEL, COMPUTE_INTERFACES, figureText, interfaceCount, type ComputeInterfaceKind, type ComputeProfile } from '@core/compute';

/** What the Details panel draws of a compute profile (brief 217, L1): pure, so it is tested without a window. */

export interface ComputeTile {
  key: 'cpu' | 'memory' | 'ai' | 'power';
  label: string;
  value: string;
  sub?: string;
}

const gb = (n: number) => `${n} GB`;
const watts = (n: number) => `${n} W`;

/** The four numbers a person looks for first: processor, memory, what its accelerator does, what it draws. */
export function computeTiles(profile: ComputeProfile): ComputeTile[] {
  const tiles: ComputeTile[] = [];
  const p = profile.processor;
  if (p) tiles.push({ key: 'cpu', label: 'Processor', value: `${p.cores} cores`, sub: [p.name, p.clock_GHz ? `${p.clock_GHz} GHz` : null].filter(Boolean).join(' · ') });
  const m = profile.memory;
  if (m) tiles.push({ key: 'memory', label: 'Memory', value: gb(m.size_GB), sub: [m.type, m.bandwidth_GBps ? `${m.bandwidth_GBps} GB/s` : null].filter(Boolean).join(' · ') || undefined });
  const a = profile.accelerator;
  if (a) {
    // The figure its maker leads with: the largest of the first unit stated, with its basis.
    const first = a.performance[0];
    const lead = first ? a.performance.filter((f) => f.unit === first.unit).reduce((best, f) => (f.value > best.value ? f : best), first) : undefined;
    tiles.push({ key: 'ai', label: 'AI', value: lead ? `${lead.value} ${lead.unit}` : 'not stated', sub: [lead?.basis, a.memory_GB ? `${a.memory_GB} GB of its own` : null].filter(Boolean).join(' · ') || a.name });
  }
  const w = profile.power;
  if (w && (w.max_W !== undefined || w.typical_W !== undefined || w.supply_V)) {
    const range = w.max_W === undefined ? (w.typical_W !== undefined ? `${watts(w.typical_W)} typical` : 'not stated') : w.min_W !== undefined ? `${w.min_W}–${w.max_W} W` : `up to ${watts(w.max_W)}`;
    tiles.push({ key: 'power', label: 'Power', value: range, sub: w.supply_V ? `${w.supply_V.min === w.supply_V.max ? w.supply_V.min : `${w.supply_V.min}–${w.supply_V.max}`} V in` : undefined });
  }
  return tiles;
}

/** The power modes on one scale from zero to the most it draws — or to what a rail feeding it gives, `also` — where each stands, 0 … 1. */
export function powerScale(profile: ComputeProfile, also: number[] = []): { max: number; modes: { w: number; x: number }[]; from: number; to: number } | null {
  const w = profile.power;
  if (!w?.max_W) return null;
  const top = Math.max(w.max_W, ...(w.modes_W ?? []), ...also);
  const at = (n: number) => Math.min(1, Math.max(0, n / top));
  // Without named modes, what it draws typically and at most are the marks.
  const marks = w.modes_W?.length ? w.modes_W : [w.typical_W, w.max_W].filter((n): n is number => n !== undefined);
  return { max: top, modes: [...new Set(marks)].sort((a, b) => a - b).map((n) => ({ w: n, x: at(n) })), from: at(w.min_W ?? w.idle_W ?? 0), to: at(w.max_W) };
}

export interface InterfaceRow {
  kind: ComputeInterfaceKind;
  label: string;
  count: number;
  /** How many the robot uses, where the budget counts them. */
  used?: number;
  lines: string[];
}

/** Its interfaces by kind, in one order, each with how many there are and, where it is counted, how many the robot uses. */
export function interfaceRows(profile: ComputeProfile, used: Partial<Record<ComputeInterfaceKind, number>> = {}): InterfaceRow[] {
  return COMPUTE_INTERFACES.flatMap((kind) => {
    const lines = profile.interfaces.filter((line) => line.kind === kind);
    if (!lines.length) return [];
    const { count } = interfaceCount(profile, kind);
    return [{ kind, label: COMPUTE_INTERFACE_LABEL[kind], count, ...(used[kind] !== undefined ? { used: used[kind] } : {}), lines: lines.map((line) => [line.count > 1 || lines.length > 1 ? `${line.count} ×` : null, line.detail ?? COMPUTE_INTERFACE_LABEL[kind], !line.detail && line.Gbps ? `${line.Gbps} Gbit/s` : null, !line.detail && line.lanes ? `${line.lanes} lanes` : null].filter(Boolean).join(' ')) }];
  });
}

/** Every figure's source once, with what it is the source of: what a person checks a number against. */
export function sourcesOf(profile: ComputeProfile): { source: string; of: string[] }[] {
  const out = new Map<string, string[]>();
  const add = (source: string | undefined, of: string) => {
    if (!source) return;
    const list = out.get(source) ?? [];
    if (!list.includes(of)) list.push(of);
    out.set(source, list);
  };
  add(profile.processor?.source, 'processor');
  add(profile.memory?.source, 'memory');
  add(profile.accelerator?.source, 'accelerator');
  for (const f of profile.accelerator?.performance ?? []) add(f.source, figureText(f));
  add(profile.power?.source, 'power');
  add(profile.os?.source, 'software');
  for (const line of profile.interfaces) add(line.source, COMPUTE_INTERFACE_LABEL[line.kind].toLowerCase());
  add(profile.module?.source, 'module');
  return [...out].map(([source, of]) => ({ source, of }));
}
