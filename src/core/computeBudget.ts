import { acceleratorMemory, isComputer, type ComputeNeed, type ComputeProfile, type StatedFigure } from './compute';
import { modelNeeds } from './ai/models';
import { electricalView, type NetFacts } from './electricalReview';
import type { Finding } from './rules';
import { runRules, type Rule } from './rules';
import { defaultSchematicIcon } from './schematicAppearance';
import type { Issue, ModuleDef, ModuleLookup, PinDef, Project } from './types';
import { COMPUTE_RULES } from './computeRules';

/**
 * The budget of a computer in the robot (brief 217, L1): what it is asked to carry against what its maker says it can — the
 * power its supply rail can give, the cameras and CAN devices joined to it against its ports, and what something to be run on
 * it states it needs. The facts are worked out here once; each rule of `COMPUTE_RULES` is a module that says what they mean.
 */

/** How something is joined to a computer: by a wire whose two ends they are, by a signal net, or mounted on it. */
export type Joined = 'wire' | 'net' | 'mate';

/** A rail a computer's supply input is on, and what it can give. */
export interface Feed {
  pin: string;
  net: string;
  volts: number | null;
  /** The most it reaches: a battery fully charged. */
  peak: number | null;
  /** Where its voltage comes from: a supply on it, or its name. */
  from: NetFacts['from'];
  /** Each supply on it with the current its data states, in amps; none when it states none. */
  sources: { pin: string; part: string; volts: number; limitA?: number }[];
  /** What the supplies give together, in watts; absent when one of them states no current. */
  available_W?: number;
  /** What the rail's other loads take, by their data: other computers at their peak, the rest at their rated current. */
  others_W: number;
  /** Other loads on the rail whose data states no current. */
  othersUnknown: string[];
  /** The supply pin's own range, when its module states one. */
  pinRange?: { vmin?: number; vmax?: number };
}

export interface Attached {
  partId: string;
  name: string;
  via: Joined;
}

/** A computer of the robot as the rules read it. */
export interface ComputeFacts {
  partId: string;
  name: string;
  def: ModuleDef;
  profile: ComputeProfile;
  /** Its supply inputs, by pin id. */
  supplyPins: string[];
  feeds: Feed[];
  /** Whether any of its pins is wired. */
  wired: boolean;
  /** Accelerators on it (an AI HAT on a Pi): they add their figures and draw from it. */
  accelerators: (Attached & { profile: ComputeProfile })[];
  /** Cameras joined to it, and whether each is a CSI camera (a USB one needs no camera port). */
  cameras: (Attached & { csi: boolean })[];
  /** CAN devices joined to it, and the CAN-high net each is on, when it is wired so. */
  can: (Attached & { bus?: string })[];
  /** What it draws at most with what is on it; absent when its maker or an accelerator's states no peak. */
  draw_W?: number;
  /** The performance figures of it and of what is on it, each with the part it is of. */
  performance: (StatedFigure & { of: string })[];
  memory_GB?: number;
  accelerator_memory_GB?: number;
  /** What it is stated to have to run. */
  needs: ComputeNeed[];
}

export interface ComputeView {
  project: Project;
  lookup: ModuleLookup;
  computers: ComputeFacts[];
}

/** What a rule of the budget found: the computer it is about, the parts and nets it names. */
export interface ComputeIssue extends Finding {
  computer: string;
  parts: string[];
  nets?: string[];
}

export type ComputeRule = Rule<ComputeView, ComputeIssue>;

const number = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const round = (n: number) => Math.round(n * 10) / 10;

/** The current a supply's data states it may give: a regulator's limit, or a battery's capacity times its C rating. */
function supplyLimit(def: ModuleDef | undefined): number | undefined {
  if (!def) return undefined;
  const stated = number(def.specs.continuous_current_A) ?? number(def.specs.max_current_A);
  if (stated !== undefined) return stated;
  const mAh = number(def.specs.capacity_mAh), c = number(def.specs.discharge_C);
  return mAh !== undefined && c !== undefined ? (mAh / 1000) * c : undefined;
}

const isCamera = (def: ModuleDef | undefined) => def?.category === 'sensor' && defaultSchematicIcon(def) === 'camera';
const usbCamera = (def: ModuleDef) => /usb/i.test(String(def.specs.interface ?? '')) && !/csi|mipi/i.test(String(def.specs.interface ?? ''));
const canPin = (pin: PinDef) => /\bCAN/i.test(pin.name) || !!pin.functions?.some((f) => /^CAN/i.test(f));
const canHigh = (pin: PinDef) => /CAN_?H|CANH/i.test(pin.name) || !!pin.functions?.some((f) => /^CAN_?H/i.test(f));
const isCanDevice = (def: ModuleDef | undefined) => !!def && !def.compute && (!!def.pins?.some(canPin) || /\bCAN\b/.test(String(def.specs.interface ?? '')));

/** The facts of every computer in the robot, worked out once for all the rules. */
export function computeView(project: Project, lookup: ModuleLookup, needs: Record<string, ComputeNeed[]> = {}): ComputeView {
  const parts = project.parts.filter((part) => isComputer(lookup(part.moduleId)));
  if (!parts.length) return { project, lookup, computers: [] };
  const electrical = electricalView(project, lookup);
  const byId = new Map(project.parts.map((part) => [part.id, part]));
  const defOf = (id: string) => { const part = byId.get(id); return part ? lookup(part.moduleId) : undefined; };
  const nameOf = (id: string) => byId.get(id)?.name ?? id;

  // Who is joined to whom: wires end to end, signal nets, mates.
  const joined = new Map<string, Map<string, Joined>>();
  const join = (a: string, b: string, via: Joined) => {
    if (a === b) return;
    for (const [x, y] of [[a, b], [b, a]]) {
      const map = joined.get(x) ?? new Map<string, Joined>();
      if (!map.has(y)) map.set(y, via);
      joined.set(x, map);
    }
  };
  for (const part of project.parts) {
    const route = part.route;
    if (route && route.length >= 2) join(route[0].partId, route[route.length - 1].partId, 'wire');
  }
  for (const facts of electrical.nets) {
    if (facts.kind !== 'signal') continue;
    const ids = [...new Set(facts.net.nodes.map((node) => node.partId))];
    for (const a of ids) for (const b of ids) if (a < b) join(a, b, 'net');
  }
  for (const mate of project.mates) join(mate.a.partId, mate.b.partId, 'mate');

  const computers = parts.map((part): ComputeFacts => {
    const def = lookup(part.moduleId)!, profile = def.compute!;
    const pins = def.pins ?? [];
    const supplyPins = pins.filter((pin) => pin.kind === 'power_in' && !part.schematic?.noConnect?.includes(pin.id));
    const wired = pins.some((pin) => !!electrical.netOf({ partId: part.id, pinId: pin.id }));
    const near = joined.get(part.id) ?? new Map<string, Joined>();

    const accelerators = [...near].flatMap(([id, via]) => {
      const other = defOf(id);
      return other?.compute?.kind === 'accelerator' ? [{ partId: id, name: nameOf(id), via, profile: other.compute }] : [];
    });
    // A camera or a CAN device only mounted on it is not plugged into it: those count by a wire or nets.
    const plugged = [...near].filter(([, via]) => via !== 'mate');
    const cameras = plugged.flatMap(([id, via]) => {
      const other = defOf(id);
      return isCamera(other) ? [{ partId: id, name: nameOf(id), via, csi: !usbCamera(other!) }] : [];
    });
    const can = plugged.flatMap(([id, via]) => {
      const other = defOf(id);
      if (!isCanDevice(other)) return [];
      const high = other!.pins?.filter(canHigh).map((pin) => electrical.netOf({ partId: id, pinId: pin.id })?.net.name).find(Boolean);
      return [{ partId: id, name: nameOf(id), via, ...(high ? { bus: high } : {}) }];
    });

    const peaks = [profile.power?.max_W, ...accelerators.map((a) => a.profile.power?.max_W)];
    const draw_W = peaks.every((w) => w !== undefined) ? peaks.reduce((n: number, w) => n + (w as number), 0) : undefined;
    const performance = [
      ...(profile.accelerator?.performance ?? []).map((f) => ({ ...f, of: part.id })),
      ...accelerators.flatMap((a) => (a.profile.accelerator?.performance ?? []).map((f) => ({ ...f, of: a.partId }))),
    ];
    const ownAccelerator = acceleratorMemory(profile);
    // An accelerator that works in its host's memory (an AI HAT on a Pi) has the host's.
    const stackedMemory = accelerators.map((a) => acceleratorMemory(a.profile) ?? (a.profile.accelerator?.shared ? profile.memory?.size_GB : undefined)).filter((n): n is number => n !== undefined);
    const accelerator_memory_GB = [ownAccelerator, ...stackedMemory].filter((n): n is number => n !== undefined).reduce((a: number | undefined, b) => (a === undefined || b > a ? b : a), undefined);

    const feeds = supplyPins.flatMap((pin): Feed[] => {
      const rail = electrical.netOf({ partId: part.id, pinId: pin.id });
      if (!rail || rail.kind !== 'rail') return [];
      const sources = rail.sources.map((source) => {
        const limitA = supplyLimit(defOf(source.part));
        return { pin: source.pin, part: source.part, volts: source.volts, ...(limitA !== undefined ? { limitA } : {}) };
      });
      const volts = rail.volts;
      const available_W = volts !== null && sources.length && sources.every((s) => s.limitA !== undefined) ? round(sources.reduce((n, s) => n + s.limitA! * s.volts, 0)) : undefined;
      let others_W = 0;
      const othersUnknown: string[] = [];
      for (const load of rail.loads) {
        if (load.part === part.id || accelerators.some((a) => a.partId === load.part)) continue;
        const other = defOf(load.part);
        const w = other?.compute?.power?.max_W ?? (load.ratedA !== undefined && volts !== null ? load.ratedA * volts : undefined);
        if (w === undefined) { if (!othersUnknown.includes(load.part)) othersUnknown.push(load.part); }
        else others_W += w;
      }
      return [{ pin: `${part.id}.${pin.id}`, net: rail.net.name, volts, peak: rail.peak, from: rail.from, sources, ...(available_W !== undefined ? { available_W } : {}), others_W: round(others_W), othersUnknown, ...(pin.vmin !== undefined || pin.vmax !== undefined ? { pinRange: { ...(pin.vmin !== undefined ? { vmin: pin.vmin } : {}), ...(pin.vmax !== undefined ? { vmax: pin.vmax } : {}) } } : {}) }];
    });
    // Each rail once: two pins of a kit on one rail are one feed.
    const seen = new Set<string>();
    const distinct = feeds.filter((feed) => (seen.has(feed.net) ? false : (seen.add(feed.net), true)));

    return {
      partId: part.id, name: part.name, def, profile, supplyPins: supplyPins.map((pin) => pin.id), feeds: distinct, wired,
      accelerators, cameras, can, ...(draw_W !== undefined ? { draw_W } : {}), performance,
      ...(profile.memory ? { memory_GB: profile.memory.size_GB } : {}),
      ...(accelerator_memory_GB !== undefined ? { accelerator_memory_GB } : {}),
      needs: needs[part.id] ?? [],
    };
  });
  return { project, lookup, computers };
}

/** Runs the budget's rules: their findings, errors first, and how many of each severity. */
export function computeBudget(project: Project, lookup: ModuleLookup, needs: Record<string, ComputeNeed[]> = {}, rules: readonly ComputeRule[] = COMPUTE_RULES): { view: ComputeView; issues: ComputeIssue[]; counts: Record<'error' | 'warning' | 'info', number> } {
  const view = computeView(project, lookup, needs);
  const { findings, counts } = view.computers.length ? runRules(rules, view, (rule, message): ComputeIssue => ({ rule: rule.id, severity: 'info', message, computer: '', parts: [] })) : { findings: [], counts: { error: 0, warning: 0, info: 0 } };
  return { view, issues: findings, counts };
}

/** The budget as design issues, for the checks that run after every change (core/checks.ts). */
export function computeIssues(project: Project, lookup: ModuleLookup): Issue[] {
  return computeBudget(project, lookup, modelNeeds(project)).issues.map((issue) => ({ severity: issue.severity, code: issue.rule, message: issue.message, parts: issue.parts, ...(issue.nets?.[0] ? { net: issue.nets[0] } : {}) }));
}
