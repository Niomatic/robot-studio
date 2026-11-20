import { z } from 'zod';
import { COMPUTE_KINDS, comparable, figureText, interfaceCount, normalizeNeed, type ComputeNeed } from '@core/compute';
import { computeBudget } from '@core/computeBudget';
import { COMPUTE_RULES } from '@core/computeRules';
import type { ModuleDef } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';

/** A computer of the catalogue as an agent compares it with others: what it is, what it carries, what it draws. */
function boardBrief(def: ModuleDef) {
  const c = def.compute!;
  return {
    id: def.id,
    name: def.name,
    kind: c.kind,
    ...(def.manufacturer ? { maker: def.manufacturer } : {}),
    ...(c.processor ? { processor: `${c.processor.cores} × ${c.processor.name}${c.processor.clock_GHz ? ` up to ${c.processor.clock_GHz} GHz` : ''}` } : {}),
    ...(c.memory ? { memory_GB: c.memory.size_GB, ...(c.memory.type ? { memoryType: c.memory.type } : {}) } : {}),
    ...(c.accelerator ? { accelerator: c.accelerator.name, performance: c.accelerator.performance.map(figureText), ...(c.accelerator.memory_GB ? { acceleratorMemory_GB: c.accelerator.memory_GB } : c.accelerator.shared ? { acceleratorMemory: 'shared with the system' } : {}) } : {}),
    ...(c.power ? { power: { ...(c.power.min_W !== undefined ? { min_W: c.power.min_W } : {}), ...(c.power.max_W !== undefined ? { max_W: c.power.max_W } : {}), ...(c.power.modes_W ? { modes_W: c.power.modes_W } : {}), ...(c.power.supply_V ? { supply_V: c.power.supply_V } : {}), ...(c.power.basis ? { basis: c.power.basis } : {}) } } : {}),
    interfaces: c.interfaces.map((line) => `${line.count} × ${line.detail ?? line.kind}`),
    ...(c.module ? { module: `${c.module.connector}, ${c.module.size_mm[0]} × ${c.module.size_mm[1]} mm` } : {}),
    ...(c.host ? { host: c.host } : {}),
    ...(c.os ? { os: c.os.name } : {}),
    ...(def.mass_g ? { mass_g: def.mass_g } : {}),
  };
}

const sourced = { source: z.string().optional().describe('Where it was read: document, number, version, address, page or table') };
const figure = z.object({ value: z.number().min(0), unit: z.string().describe('As the maker writes it: "TOPS", "TFLOPS"'), basis: z.string().optional().describe('What it is counted on: "INT8, sparse"'), ...sourced }).strict();

/** A computer's compute profile as an agent gives it in define_module (brief 217, L1); the module gate checks every figure. */
export const computeSchema = z.object({
  kind: z.enum(COMPUTE_KINDS as [string, ...string[]]),
  processor: z.object({ name: z.string(), cores: z.number().int().min(1), clock_GHz: z.number().optional(), ...sourced }).strict().optional(),
  memory: z.object({ size_GB: z.number(), type: z.string().optional(), bus_bits: z.number().int().optional(), bandwidth_GBps: z.number().optional(), ...sourced }).strict().optional(),
  accelerator: z.object({ name: z.string(), performance: z.array(figure).max(16), memory_GB: z.number().optional().describe('Its own memory'), shared: z.boolean().optional().describe('It works in the system (or host) memory'), ...sourced }).strict().optional(),
  power: z.object({ max_W: z.number().optional().describe('The most it draws, as its maker states it'), min_W: z.number().optional(), idle_W: z.number().optional(), typical_W: z.number().optional(), modes_W: z.array(z.number()).max(16).optional(), supply_V: z.object({ min: z.number(), max: z.number() }).strict().optional(), basis: z.string().optional(), ...sourced }).strict().optional(),
  os: z.object({ name: z.string(), ...sourced }).strict().optional(),
  interfaces: z.array(z.object({ kind: z.enum(['csi', 'can', 'ethernet', 'usb', 'pcie', 'm2', 'display']), count: z.number().int().min(0), detail: z.string().optional(), lanes: z.number().int().optional(), Gbps: z.number().optional(), ...sourced }).strict()).max(32).optional(),
  module: z.object({ connector: z.string(), size_mm: z.tuple([z.number(), z.number()]), ...sourced }).strict().optional(),
  host: z.string().optional(),
}).strict().describe("A computer's compute profile (list_compute_boards shows the catalogue's): every figure from its maker's data sheet with its source, a performance figure with its unit and basis as stated, never converted; leave out what the data sheet does not say");

const need = z.object({
  what: z.string().optional().describe('What states it: "walking policy", "vision model"'),
  memory_GB: z.number().min(0).optional(),
  accelerator_memory_GB: z.number().min(0).optional().describe('Memory the model runs in: an accelerator\'s own, or a Jetson\'s shared system memory'),
  performance: z.object({ value: z.number().min(0), unit: z.string(), basis: z.string().optional() }).strict().optional().describe('A rate of work as a maker states it, e.g. { value: 40, unit: "TOPS", basis: "INT8, sparse" }: held only to a figure of the same unit and basis, never converted'),
  cameras: z.number().int().min(0).optional().describe('CSI cameras it needs on this computer'),
  can_buses: z.number().int().min(0).optional(),
}).strict();

/** AI computers as typed parts (brief 217, L1): finding one by what it carries, and the budget of one in the robot. */
export function registerComputeTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool('list_compute_boards', {
    description: 'The computers Robot Studio knows with their compute profile — AI developer kits (Jetson), modules that need a carrier, single-board computers, accelerators that go on one (an AI HAT) — each with its processor, memory, AI accelerator and the performance its maker states (unit and basis as stated, never converted: "67 TOPS (INT8, sparse)"), its power range and supply voltage, its interfaces counted (CSI cameras, CAN, Ethernet, USB, PCIe, M.2), and for a module its connector. Filter by the least memory, the most power, a performance unit with the least value (and basis), and kind. Choose a computer by what the robot has to run on it — the model and its memory, the cameras, the buses, the battery — then add_part it and read check_compute_budget. get_module gives the full profile with the source of every figure.',
    input: {
      min_memory_GB: z.number().min(0).optional(),
      max_power_W: z.number().min(0).optional().describe('Only computers whose stated peak power is at most this'),
      performance_unit: z.string().optional().describe('Only computers stating a figure in this unit, e.g. "TOPS", "TFLOPS"'),
      performance_basis: z.string().optional().describe('With performance_unit: the basis the figure must state, e.g. "INT8, sparse"'),
      min_performance: z.number().min(0).optional().describe('With performance_unit: the least value'),
      min_cameras: z.number().int().min(0).optional().describe('Only computers with at least this many CSI camera ports'),
      min_can: z.number().int().min(0).optional().describe('Only computers with at least this many CAN ports'),
      kind: z.enum(COMPUTE_KINDS as [string, ...string[]]).optional(),
    },
  }, (a) => {
    if ((a.min_performance !== undefined || a.performance_basis !== undefined) && !a.performance_unit) throw new Error('Give performance_unit with min_performance or performance_basis: a figure is only compared in its own unit.');
    const seen = new Set<string>();
    const all = [...store.catalog, ...store.project.customModules].filter((def) => def.compute && !seen.has(def.id) && seen.add(def.id));
    const boards = all.filter((def) => {
      const c = def.compute!;
      if (a.kind && c.kind !== a.kind) return false;
      if (a.min_memory_GB !== undefined && !((c.memory?.size_GB ?? 0) >= a.min_memory_GB)) return false;
      if (a.max_power_W !== undefined && !(c.power?.max_W !== undefined && c.power.max_W <= a.max_power_W)) return false;
      if (a.performance_unit) {
        const figures = comparable(c.accelerator?.performance ?? [], { unit: a.performance_unit, ...(a.performance_basis ? { basis: a.performance_basis } : {}) });
        if (!figures.length || (a.min_performance !== undefined && !figures.some((f) => f.value >= a.min_performance!))) return false;
      }
      if (a.min_cameras !== undefined && interfaceCount(c, 'csi').count < a.min_cameras) return false;
      if (a.min_can !== undefined && interfaceCount(c, 'can').count < a.min_can) return false;
      return true;
    });
    return { total: boards.length, boards: boards.map(boardBrief), ...(boards.length < all.length ? { of: all.length } : {}) };
  });

  tool('check_compute_budget', {
    description: `The budget of the computers in the robot: what each is asked to carry against what its maker says it can — ${COMPUTE_RULES.map((rule) => `${rule.id} (${rule.what})`).join('; ')}. For each computer: the rails its supply input is on with what they give and what else they feed, what it draws at its peak with what is mounted on it, the cameras and CAN devices joined to it against its ports, its memory, accelerator memory and performance figures. needs states what is to run on a computer (a policy, a model — memory, accelerator memory, a rate in the maker's unit and basis, cameras, CAN buses) and is held to it. A camera counts for a computer when a wire runs from one to the other or signal nets join them; an accelerator (an AI HAT) counts when it is mated onto it. The same findings are in run_checks; mend each, or say why it stands.`,
    input: {
      partId: z.string().optional().describe('One computer of the robot; omit for all of them'),
      needs: z.array(need).max(16).optional().describe('What is to run on partId (requires partId)'),
    },
  }, (a) => {
    const project = store.project;
    if (a.needs?.length && !a.partId) throw new Error('needs are stated for one computer: give partId.');
    if (a.partId) {
      const part = project.parts.find((p) => p.id === a.partId);
      if (!part) throw new Error(`Part "${a.partId}" does not exist.`);
      if (!store.lookup(part.moduleId)?.compute) throw new Error(`${a.partId} (${store.lookup(part.moduleId)?.name ?? part.moduleId}) has no compute profile: list_compute_boards shows the computers that have one.`);
    }
    const needs: Record<string, ComputeNeed[]> = a.partId && a.needs ? { [a.partId]: a.needs.map(normalizeNeed) } : {};
    const { view, issues, counts } = computeBudget(project, store.lookup, needs);
    const computers = view.computers.filter((c) => !a.partId || c.partId === a.partId).map((c) => ({
      partId: c.partId,
      name: c.name,
      module: c.def.id,
      kind: c.profile.kind,
      ...(c.draw_W !== undefined ? { draw_W: c.draw_W } : { draw: 'not stated by its maker' }),
      ...(c.profile.power?.supply_V ? { supply_V: c.profile.power.supply_V } : {}),
      feeds: c.feeds.map((feed) => ({ pin: feed.pin, net: feed.net, volts: feed.volts, ...(feed.peak !== null && feed.volts !== null && feed.peak > feed.volts ? { peak: feed.peak } : {}), sources: feed.sources, ...(feed.available_W !== undefined ? { available_W: feed.available_W } : {}), others_W: feed.others_W, ...(feed.othersUnknown.length ? { othersStatingNoCurrent: feed.othersUnknown } : {}) })),
      ...(c.supplyPins.length && !c.feeds.length ? { unfed: c.supplyPins.map((pin) => `${c.partId}.${pin}`) } : {}),
      accelerators: c.accelerators.map((x) => ({ partId: x.partId, name: x.name, via: x.via })),
      cameras: { joined: c.cameras.map((x) => ({ partId: x.partId, via: x.via, csi: x.csi })), ports: interfaceCount(c.profile, 'csi').count },
      can: { joined: c.can.map((x) => ({ partId: x.partId, via: x.via, ...(x.bus ? { bus: x.bus } : {}) })), ports: interfaceCount(c.profile, 'can').count },
      ...(c.memory_GB !== undefined ? { memory_GB: c.memory_GB } : {}),
      ...(c.accelerator_memory_GB !== undefined ? { accelerator_memory_GB: c.accelerator_memory_GB } : {}),
      performance: c.performance.map((f) => `${figureText(f)}${f.of === c.partId ? '' : ` — on ${f.of}`}`),
      issues: issues.filter((issue) => issue.computer === c.partId),
    }));
    if (!view.computers.length) return { computers: [], note: 'The robot has no computer with a compute profile yet: list_compute_boards shows them.' };
    return { counts, computers };
  });
}
