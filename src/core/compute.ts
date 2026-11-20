import type { ModuleDef } from './types';

/**
 * The compute profile of a module (brief 217, package L1): what a computer — an AI board, a single-board computer, an
 * accelerator — can carry, as its maker states it. Every figure is read from the maker's data sheet and names where it was
 * read (`source`); a performance figure keeps its unit and its basis and is never converted ("67 TOPS", "INT8, sparse").
 * What a data sheet does not say is left out, never guessed: the budget says when it cannot judge.
 */

/** A figure as its maker states it, with what it is measured on. */
export interface StatedFigure {
  value: number;
  /** As the maker writes it: "TOPS", "TFLOPS". */
  unit: string;
  /** What it is counted on: "INT8, sparse", "FP4, sparse", "MAXN SUPER mode". */
  basis?: string;
  source?: string;
}

/** What a computer is: a developer kit ready to power, a module that needs a carrier, a board, or an accelerator on a host. */
export type ComputeKind = 'developer-kit' | 'module' | 'board' | 'accelerator';

export const COMPUTE_KINDS: readonly ComputeKind[] = ['developer-kit', 'module', 'board', 'accelerator'];

export const COMPUTE_KIND_LABEL: Record<ComputeKind, string> = {
  'developer-kit': 'Developer kit',
  module: 'Module (needs a carrier board)',
  board: 'Single-board computer',
  accelerator: 'Accelerator (on a host computer)',
};

/** The interfaces a budget counts. */
export type ComputeInterfaceKind = 'csi' | 'can' | 'ethernet' | 'usb' | 'pcie' | 'm2' | 'display';

export const COMPUTE_INTERFACES: readonly ComputeInterfaceKind[] = ['csi', 'can', 'ethernet', 'usb', 'pcie', 'm2', 'display'];

export const COMPUTE_INTERFACE_LABEL: Record<ComputeInterfaceKind, string> = {
  csi: 'Cameras (MIPI CSI-2)',
  can: 'CAN',
  ethernet: 'Ethernet',
  usb: 'USB',
  pcie: 'PCIe',
  m2: 'M.2 slots',
  display: 'Display',
};

/**
 * Interfaces of one kind, counted. `count` is how many can be used at once: camera connectors on a kit, cameras a module
 * takes, CAN controllers, ports. One kind may have several lines (4 × USB-A, 1 × USB-C).
 */
export interface ComputeInterface {
  kind: ComputeInterfaceKind;
  count: number;
  /** In words: "22-pin MIPI CSI-2 connector, 2 lanes each", "USB 3.2 Gen2 Type-A". */
  detail?: string;
  /** Lanes in all, where the maker counts them (CSI, PCIe). */
  lanes?: number;
  /** Speed of each, where it is a figure: Gbit/s for Ethernet. */
  Gbps?: number;
  source?: string;
}

export interface ComputeProfile {
  kind: ComputeKind;
  processor?: { name: string; cores: number; clock_GHz?: number; source?: string };
  memory?: { size_GB: number; type?: string; bus_bits?: number; bandwidth_GBps?: number; source?: string };
  /**
   * The AI accelerator and what its maker states it does. `memory_GB` is memory of its own (a Hailo-10H); `shared` says it
   * works in the system memory (a Jetson's GPU), which is then the memory a model has.
   */
  accelerator?: { name: string; performance: StatedFigure[]; memory_GB?: number; shared?: boolean; source?: string };
  /**
   * Power: the modes the maker names, the least and the most it draws, and the voltage it is fed with. `max_W` is what the
   * budget holds a supply to; `basis` says what it is (a module's power envelope, a kit's input limit). Left out where the
   * maker does not state it: the budget then says it cannot judge.
   */
  power?: { max_W?: number; min_W?: number; idle_W?: number; typical_W?: number; modes_W?: number[]; supply_V?: { min: number; max: number }; basis?: string; source?: string };
  /** The operating system it ships with or its maker supports, as the maker names it. */
  os?: { name: string; source?: string };
  interfaces: ComputeInterface[];
  /** A module: the connector it plugs into its carrier with, and its size. */
  module?: { connector: string; size_mm: [number, number]; source?: string };
  /** An accelerator: the computer it goes on, and how. */
  host?: string;
}

/** What something to be run states it needs of its computer (a policy, package L6; an agent's plan). Nothing is converted. */
export interface ComputeNeed {
  /** What states it: "walking policy", "vision model". */
  what?: string;
  memory_GB?: number;
  accelerator_memory_GB?: number;
  /** A rate of work, as the computer's maker would state it: met only by a figure of the same unit and basis. */
  performance?: { value: number; unit: string; basis?: string };
  cameras?: number;
  can_buses?: number;
}

// ───────────────────────────── validation ─────────────────────────────

const text = (raw: unknown, what: string, max = 300): string => {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error(`${what} must be text.`);
  if (raw.length > max) throw new Error(`${what} is at most ${max} characters.`);
  return raw.trim();
};
const amount = (raw: unknown, what: string, min = 0, max = 1e6): number => {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) throw new Error(`${what} must be a number from ${min} to ${max}.`);
  return raw;
};
const whole = (raw: unknown, what: string, min = 0, max = 4096): number => {
  const n = amount(raw, what, min, max);
  if (!Number.isInteger(n)) throw new Error(`${what} must be a whole number.`);
  return n;
};
const source = (raw: unknown, what: string): { source?: string } => (raw === undefined ? {} : { source: text(raw, `${what}.source`, 800) });
const record = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === 'object' && !Array.isArray(raw);

function figure(raw: unknown, what: string): StatedFigure {
  if (!record(raw)) throw new Error(`${what} must be { value, unit, basis?, source? }.`);
  return { value: amount(raw.value, `${what}.value`, 0, 1e9), unit: text(raw.unit, `${what}.unit`, 40), ...(raw.basis !== undefined ? { basis: text(raw.basis, `${what}.basis`, 160) } : {}), ...source(raw.source, what) };
}

function iface(raw: unknown, what: string): ComputeInterface {
  if (!record(raw)) throw new Error(`${what} must be { kind, count, … }.`);
  if (!COMPUTE_INTERFACES.includes(raw.kind as ComputeInterfaceKind)) throw new Error(`${what}.kind must be one of ${COMPUTE_INTERFACES.join(', ')}.`);
  return {
    kind: raw.kind as ComputeInterfaceKind,
    count: whole(raw.count, `${what}.count`, 0, 64),
    ...(raw.detail !== undefined ? { detail: text(raw.detail, `${what}.detail`, 200) } : {}),
    ...(raw.lanes !== undefined ? { lanes: whole(raw.lanes, `${what}.lanes`, 1, 256) } : {}),
    ...(raw.Gbps !== undefined ? { Gbps: amount(raw.Gbps, `${what}.Gbps`, 0, 1000) } : {}),
    ...source(raw.source, what),
  };
}

/** Validates a compute profile from outside (MCP, a library, a file); every figure is checked, none is made up. */
export function normalizeCompute(raw: unknown): ComputeProfile {
  if (!record(raw)) throw new Error('compute must be an object.');
  if (!COMPUTE_KINDS.includes(raw.kind as ComputeKind)) throw new Error(`compute.kind must be one of ${COMPUTE_KINDS.join(', ')}.`);
  const power = raw.power;
  if (power !== undefined && !record(power)) throw new Error('compute.power must be { max_W?, min_W?, idle_W?, typical_W?, modes_W?, supply_V?, basis?, source? }.');
  const out: ComputeProfile = {
    kind: raw.kind as ComputeKind,
    interfaces: raw.interfaces === undefined ? [] : listOf(raw.interfaces, 'compute.interfaces', 32).map((item, i) => iface(item, `compute.interfaces[${i}]`)),
  };
  if (record(power)) {
    out.power = {
      ...(power.max_W !== undefined ? { max_W: amount(power.max_W, 'compute.power.max_W', 0.01, 10000) } : {}),
      ...(power.min_W !== undefined ? { min_W: amount(power.min_W, 'compute.power.min_W', 0, 10000) } : {}),
      ...(power.idle_W !== undefined ? { idle_W: amount(power.idle_W, 'compute.power.idle_W', 0, 10000) } : {}),
      ...(power.typical_W !== undefined ? { typical_W: amount(power.typical_W, 'compute.power.typical_W', 0, 10000) } : {}),
      ...(power.modes_W !== undefined ? { modes_W: listOf(power.modes_W, 'compute.power.modes_W', 16).map((w, i) => amount(w, `compute.power.modes_W[${i}]`, 0.01, 10000)) } : {}),
      ...(power.supply_V !== undefined ? { supply_V: range(power.supply_V) } : {}),
      ...(power.basis !== undefined ? { basis: text(power.basis, 'compute.power.basis', 400) } : {}),
      ...source(power.source, 'compute.power'),
    };
    if (out.power.min_W !== undefined && out.power.max_W !== undefined && out.power.min_W > out.power.max_W) throw new Error('compute.power.min_W is more than max_W.');
  }
  if (raw.processor !== undefined) {
    const p = raw.processor;
    if (!record(p)) throw new Error('compute.processor must be { name, cores, clock_GHz?, source? }.');
    out.processor = { name: text(p.name, 'compute.processor.name', 160), cores: whole(p.cores, 'compute.processor.cores', 1, 1024), ...(p.clock_GHz !== undefined ? { clock_GHz: amount(p.clock_GHz, 'compute.processor.clock_GHz', 0.001, 20) } : {}), ...source(p.source, 'compute.processor') };
  }
  if (raw.memory !== undefined) {
    const m = raw.memory;
    if (!record(m)) throw new Error('compute.memory must be { size_GB, type?, bus_bits?, bandwidth_GBps?, source? }.');
    out.memory = {
      size_GB: amount(m.size_GB, 'compute.memory.size_GB', 0.001, 100000),
      ...(m.type !== undefined ? { type: text(m.type, 'compute.memory.type', 60) } : {}),
      ...(m.bus_bits !== undefined ? { bus_bits: whole(m.bus_bits, 'compute.memory.bus_bits', 1, 8192) } : {}),
      ...(m.bandwidth_GBps !== undefined ? { bandwidth_GBps: amount(m.bandwidth_GBps, 'compute.memory.bandwidth_GBps', 0.001, 100000) } : {}),
      ...source(m.source, 'compute.memory'),
    };
  }
  if (raw.accelerator !== undefined) {
    const a = raw.accelerator;
    if (!record(a)) throw new Error('compute.accelerator must be { name, performance: [{ value, unit, basis }], memory_GB?, shared?, source? }.');
    out.accelerator = {
      name: text(a.name, 'compute.accelerator.name', 200),
      performance: listOf(a.performance ?? [], 'compute.accelerator.performance', 16).map((f, i) => figure(f, `compute.accelerator.performance[${i}]`)),
      ...(a.memory_GB !== undefined ? { memory_GB: amount(a.memory_GB, 'compute.accelerator.memory_GB', 0.001, 100000) } : {}),
      ...(a.shared === true ? { shared: true } : {}),
      ...source(a.source, 'compute.accelerator'),
    };
  }
  if (raw.os !== undefined) {
    if (!record(raw.os)) throw new Error('compute.os must be { name, source? }.');
    out.os = { name: text(raw.os.name, 'compute.os.name', 200), ...source(raw.os.source, 'compute.os') };
  }
  if (raw.module !== undefined) {
    const m = raw.module;
    if (!record(m) || !Array.isArray(m.size_mm) || m.size_mm.length !== 2) throw new Error('compute.module must be { connector, size_mm: [width, length], source? }.');
    out.module = { connector: text(m.connector, 'compute.module.connector', 120), size_mm: [amount(m.size_mm[0], 'compute.module.size_mm[0]', 1, 2000), amount(m.size_mm[1], 'compute.module.size_mm[1]', 1, 2000)], ...source(m.source, 'compute.module') };
  }
  if (raw.host !== undefined) out.host = text(raw.host, 'compute.host', 200);
  return out;
}

function listOf(raw: unknown, what: string, max: number): unknown[] {
  if (!Array.isArray(raw)) throw new Error(`${what} must be a list.`);
  if (raw.length > max) throw new Error(`${what} holds at most ${max}.`);
  return raw;
}

function range(raw: unknown): { min: number; max: number } {
  if (!record(raw)) throw new Error('compute.power.supply_V must be { min, max } in volts.');
  const min = amount(raw.min, 'compute.power.supply_V.min', 0, 1000), max = amount(raw.max, 'compute.power.supply_V.max', 0, 1000);
  if (min > max) throw new Error('compute.power.supply_V.min is more than its max.');
  return { min, max };
}

/** Validates a stated need, as an agent or a policy gives it. */
export function normalizeNeed(raw: unknown): ComputeNeed {
  if (!record(raw)) throw new Error('A need must be an object: { what?, memory_GB?, accelerator_memory_GB?, performance?, cameras?, can_buses? }.');
  const out: ComputeNeed = {};
  if (raw.what !== undefined) out.what = text(raw.what, 'need.what', 120);
  if (raw.memory_GB !== undefined) out.memory_GB = amount(raw.memory_GB, 'need.memory_GB', 0, 100000);
  if (raw.accelerator_memory_GB !== undefined) out.accelerator_memory_GB = amount(raw.accelerator_memory_GB, 'need.accelerator_memory_GB', 0, 100000);
  if (raw.performance !== undefined) {
    const f = figure(raw.performance, 'need.performance');
    out.performance = { value: f.value, unit: f.unit, ...(f.basis ? { basis: f.basis } : {}) };
  }
  if (raw.cameras !== undefined) out.cameras = whole(raw.cameras, 'need.cameras', 0, 64);
  if (raw.can_buses !== undefined) out.can_buses = whole(raw.can_buses, 'need.can_buses', 0, 64);
  return out;
}

// ───────────────────────────── reading ─────────────────────────────

/** The interfaces of a kind, added up: how many there are, and the lanes where they are counted. */
export function interfaceCount(profile: ComputeProfile | undefined, kind: ComputeInterfaceKind): { count: number; lanes?: number; stated: boolean } {
  const lines = profile?.interfaces.filter((line) => line.kind === kind) ?? [];
  const lanes = lines.reduce((n, line) => n + (line.lanes ?? 0), 0);
  return { count: lines.reduce((n, line) => n + line.count, 0), ...(lanes ? { lanes } : {}), stated: lines.length > 0 };
}

/** A figure as a person reads it: "67 TOPS (INT8, sparse)". */
export const figureText = (f: { value: number; unit: string; basis?: string }): string => `${f.value} ${f.unit}${f.basis ? ` (${f.basis})` : ''}`;

/** Two units or bases are the same when they read the same, ignoring case, spaces and punctuation. */
const same = (a: string | undefined, b: string | undefined) => (a ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '') === (b ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The figures of a computer that a stated rate can be held to: the same unit and, when the need names one, the same basis. */
export function comparable<F extends StatedFigure>(figures: readonly F[], need: { unit: string; basis?: string }): F[] {
  return figures.filter((f) => same(f.unit, need.unit) && (need.basis === undefined || same(f.basis, need.basis)));
}

/** The memory an accelerator's model runs in: its own, or the system's when it shares it. */
export function acceleratorMemory(profile: ComputeProfile): number | undefined {
  return profile.accelerator?.memory_GB ?? (profile.accelerator?.shared ? profile.memory?.size_GB : undefined);
}

/** Whether a module is a computer the budget is about: it has a compute profile and is not an accelerator on another. */
export const isComputer = (def: ModuleDef | undefined): boolean => !!def?.compute && def.compute.kind !== 'accelerator';
