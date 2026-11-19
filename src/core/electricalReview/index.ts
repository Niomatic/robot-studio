import { runRules } from '../rules';
import type { ModuleLookup, Project } from '../types';
import { capacitorRating } from './rules/capacitorRating';
import { decoupling } from './rules/decoupling';
import { enableOpen } from './rules/enableOpen';
import { i2cPullup } from './rules/i2cPullup';
import { logicLevel } from './rules/logicLevel';
import { railCurrent } from './rules/railCurrent';
import { supplyMixed } from './rules/supplyMixed';
import { supplyRange } from './rules/supplyRange';
import type { ElectricalIssue, ElectricalRule, ElectricalView } from './types';
import { electricalView } from './view';

export type { ElectricalIssue, ElectricalRule, ElectricalView, NetFacts } from './types';
export { electricalView, voltsOfName } from './view';

/**
 * Every rule of the electrical review (brief 196, B), in the order their findings are listed. A new rule is a module in `rules/`
 * that implements `ElectricalRule`, and one line here — the review, its MCP tool and the window read the interface.
 */
export const ELECTRICAL_RULES: readonly ElectricalRule[] = [supplyMixed, supplyRange, logicLevel, capacitorRating, i2cPullup, decoupling, enableOpen, railCurrent];

/** A supply rail as the review worked it out: what an agent reads to know the design's voltages. */
export interface RailFact {
  net: string;
  volts: number | null;
  /** The most it reaches (a battery fully charged), when more than its voltage. */
  peak?: number;
  /** Where the voltage comes from: a supply output on it, or its name. */
  from: 'source' | 'name' | null;
  sources: { pin: string; volts: number; limitA?: number }[];
  loads: number;
}

export interface ElectricalReview {
  issues: ElectricalIssue[];
  counts: Record<'error' | 'warning' | 'info', number>;
  rails: RailFact[];
}

/** What the review knows of every rail, for an agent: the voltages the design runs on and what gives them. */
export function railFacts(view: ElectricalView): RailFact[] {
  return view.nets.filter((facts) => facts.kind === 'rail').map((facts) => ({
    net: facts.net.name, volts: facts.volts, ...(facts.peak !== null && facts.volts !== null && facts.peak > facts.volts ? { peak: facts.peak } : {}),
    from: facts.from === 'ground' ? null : facts.from, sources: facts.sources.map((source) => ({ pin: source.pin, volts: source.volts, ...(source.limitA !== undefined ? { limitA: source.limitA } : {}) })),
    loads: facts.loads.length,
  }));
}

/** The electrical review of the whole design: the software works the facts out, its rules say what they mean, the agent decides. */
export function reviewElectrical(project: Project, lookup: ModuleLookup, rules: readonly ElectricalRule[] = ELECTRICAL_RULES): ElectricalReview {
  const view = electricalView(project, lookup);
  const { findings, counts } = runRules(rules, view, (rule, message): ElectricalIssue => ({ rule: rule.id, severity: 'info', message, parts: [] }));
  return { issues: findings, counts, rails: railFacts(view) };
}
