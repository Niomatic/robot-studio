import { pcbConfiguration, PCB_COPPER_LAYERS, type PcbCopperLayer } from './pcbConfiguration';
import { normalizePcbPolygon } from './pcbZoneGeometry';
import type { Pcb, Vec2 } from './types';

/**
 * Design rules with a scope (brief 159), as Altium's rules are scoped: to some nets, between two net classes, to copper
 * layers, or to an area of the board (Altium's room). A scoped rule tightens what applies there — a wider clearance round a
 * high-voltage area, a narrower track allowed nowhere on an inner layer — and KiCad's own rule engine enforces it, in its
 * check, its pour filler and its router. Loosening a rule for some nets is what net classes are for.
 */
export type PcbRuleScope =
  | { kind: 'nets'; nets: string[] }
  | { kind: 'classes'; a: string; b: string }
  | { kind: 'layers'; layers: PcbCopperLayer[] }
  /** An area of the board on some copper layers (all when left out): what lies in it or crosses it. */
  | { kind: 'area'; polygon: Vec2[]; layers?: PcbCopperLayer[] };

export interface PcbScopedRule {
  id: string; name: string; scope: PcbRuleScope;
  /** The least copper-to-copper clearance there, mm. */
  clearance?: number;
  /** Track width there, mm: the least, and the most. */
  trackWidth?: { min?: number; max?: number };
  /** Off, the rule is kept but not written for KiCad. */
  disabled?: boolean;
}

export const MAX_SCOPED_RULES = 64;
export const RULE_SCOPES = ['nets', 'classes', 'layers', 'area'] as const;

function fail(message: string): never { throw new Error(message); }
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
function keys(value: unknown, allowed: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!plain(value) || Object.keys(value).some((key) => !allowed.includes(key))) fail(`${label} has fields other than ${allowed.join(', ')}.`);
}
function length(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < .05 || value > 10) fail(`${label} must be from 0.05 to 10 mm.`);
  return +value.toFixed(4);
}

/** A rule as a command or a saved board gives it; it must tighten the board's own clearance and least track width. */
export function normalizePcbScopedRule(value: unknown, pcb: Pcb, netIds?: readonly string[]): PcbScopedRule {
  keys(value, ['id', 'name', 'scope', 'clearance', 'trackWidth', 'disabled'], 'A scoped rule');
  if (typeof value.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(value.id)) fail('A scoped rule\'s id starts with a letter and holds letters, digits, dashes or underscores (at most 48).');
  // Written into KiCad's rules file, where one rule it cannot read silently drops them all: no control characters.
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 80 || /[\u0000-\u001f\u007f]/.test(value.name)) fail('A scoped rule needs a name of 1–80 characters, on one line.');
  const { rules, copperLayers } = pcbConfiguration(pcb);
  const layers = (list: unknown, label: string): PcbCopperLayer[] => {
    if (!Array.isArray(list) || !list.length || list.some((layer) => !PCB_COPPER_LAYERS.includes(layer))) fail(`${label} names copper layers: ${PCB_COPPER_LAYERS.join(', ')}.`);
    const missing = (list as PcbCopperLayer[]).find((layer) => !copperLayers.includes(layer));
    if (missing) fail(`${label}: this board has no ${missing} copper layer.`);
    return [...new Set(list as PcbCopperLayer[])];
  };
  const raw = value.scope;
  if (!plain(raw) || !RULE_SCOPES.includes(raw.kind as never)) fail(`A rule's scope is one of ${RULE_SCOPES.join(', ')}.`);
  let scope: PcbRuleScope;
  switch (raw.kind as PcbRuleScope['kind']) {
    case 'nets': {
      keys(raw, ['kind', 'nets'], 'A nets scope');
      if (!Array.isArray(raw.nets) || !raw.nets.length || raw.nets.length > 256 || raw.nets.some((net) => typeof net !== 'string')) fail('A nets scope names 1–256 nets by id.');
      const nets = [...new Set(raw.nets as string[])], unknown = netIds && nets.find((net) => !netIds.includes(net));
      if (unknown) fail(`Net ${unknown} is not on this board.`);
      scope = { kind: 'nets', nets };
      break;
    }
    case 'classes': {
      keys(raw, ['kind', 'a', 'b'], 'A classes scope');
      const classes = (pcb.netClasses?.classes ?? []).map((item) => item.id);
      for (const side of [raw.a, raw.b]) if (typeof side !== 'string' || !classes.includes(side)) fail(`A classes scope names two net classes of this board by id${classes.length ? `: ${classes.join(', ')}` : '; it has none'}.`);
      scope = { kind: 'classes', a: raw.a as string, b: raw.b as string };
      break;
    }
    case 'layers': {
      keys(raw, ['kind', 'layers'], 'A layers scope');
      scope = { kind: 'layers', layers: layers(raw.layers, 'A layers scope') };
      break;
    }
    case 'area': {
      keys(raw, ['kind', 'polygon', 'layers'], 'An area scope');
      if (!Array.isArray(raw.polygon) || raw.polygon.length > 256) fail('An area scope is a polygon of 3–256 corners.');
      const polygon = normalizePcbPolygon({ outer: raw.polygon, holes: [] }, pcb).outer;
      scope = { kind: 'area', polygon, ...(raw.layers !== undefined ? { layers: layers(raw.layers, 'An area scope') } : {}) };
      break;
    }
  }
  const result: PcbScopedRule = { id: value.id, name: value.name.trim(), scope };
  if (value.clearance !== undefined) {
    result.clearance = length(value.clearance, 'A scoped clearance');
    if (result.clearance < rules.clearance) fail(`A scoped rule tightens: its clearance ${result.clearance} mm is less than the board's ${rules.clearance} mm. Give those nets a net class to loosen it.`);
  }
  if (value.trackWidth !== undefined) {
    keys(value.trackWidth, ['min', 'max'], 'A scoped track width');
    const width: { min?: number; max?: number } = {};
    if (value.trackWidth.min !== undefined) width.min = length(value.trackWidth.min, 'A scoped least track width');
    if (value.trackWidth.max !== undefined) width.max = length(value.trackWidth.max, 'A scoped largest track width');
    const least = Math.min(rules.signalWidth, rules.powerWidth, ...(pcb.netClasses?.classes ?? []).map((item) => item.minWidth));
    if (width.min !== undefined && width.min < least) fail(`A scoped rule tightens: a least width of ${width.min} mm is under the board's ${least} mm.`);
    if (width.min !== undefined && width.max !== undefined && width.max < width.min) fail('A scoped track width\'s largest is under its least.');
    if (width.min === undefined && width.max === undefined) fail('A scoped track width gives min, max or both.');
    result.trackWidth = width;
  }
  if (result.clearance === undefined && !result.trackWidth) fail('A scoped rule sets a clearance, a track width or both.');
  if (value.disabled !== undefined) { if (typeof value.disabled !== 'boolean') fail('A rule is disabled or not: true or false.'); if (value.disabled) result.disabled = true; }
  return result;
}

/** Checked on load: a rule that names a net that left the board loses it, and goes with its last net. */
export function normalizePcbScopedRules(value: unknown, pcb: Pcb, netIds?: readonly string[]): PcbScopedRule[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_SCOPED_RULES) fail(`A board holds at most ${MAX_SCOPED_RULES} scoped rules.`);
  const seen = new Set<string>(), rules: PcbScopedRule[] = [];
  for (const item of value) {
    const raw = plain(item) && plain(item.scope) && item.scope.kind === 'nets' && netIds && Array.isArray(item.scope.nets) ? { ...item, scope: { ...item.scope, nets: item.scope.nets.filter((net) => netIds.includes(net as string)) } } : item;
    if (plain(raw) && plain(raw.scope) && raw.scope.kind === 'nets' && Array.isArray(raw.scope.nets) && !raw.scope.nets.length) continue;
    const rule = normalizePcbScopedRule(raw, pcb, netIds);
    if (seen.has(rule.id)) fail(`Scoped rule ${rule.id} is listed twice.`);
    seen.add(rule.id); rules.push(rule);
  }
  return rules.length ? rules : undefined;
}

/** Whether KiCad's own rules have to judge this board's copper: net classes, or scoped rules in effect. */
export const hasNativeRules = (pcb: Pcb): boolean => !!(pcb.netClasses?.classes.length || pcb.scopedRules?.some((rule) => !rule.disabled));

/** What a rule asks, and where, in a line: "Clearance ≥ 1 mm · in an area on all copper". */
export function describeScopedRule(rule: PcbScopedRule, netName: (id: string) => string = (id) => id, className: (id: string) => string = (id) => id): string {
  const what = [rule.clearance !== undefined ? `clearance ≥ ${rule.clearance} mm` : '', rule.trackWidth ? `track ${rule.trackWidth.min !== undefined ? `≥ ${rule.trackWidth.min}` : ''}${rule.trackWidth.min !== undefined && rule.trackWidth.max !== undefined ? ' and ' : ''}${rule.trackWidth.max !== undefined ? `≤ ${rule.trackWidth.max}` : ''} mm` : ''].filter(Boolean).join(', ');
  const layers = (list?: PcbCopperLayer[]) => {
    if (!list) return 'all copper';
    const names = list.map((layer) => layer.startsWith('inner') ? `inner ${layer.slice(5)}` : layer);
    return `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} copper`;
  };
  const where = rule.scope.kind === 'nets' ? `on ${rule.scope.nets.slice(0, 3).map(netName).join(', ')}${rule.scope.nets.length > 3 ? ` and ${rule.scope.nets.length - 3} more` : ''}`
    : rule.scope.kind === 'classes' ? `between ${className(rule.scope.a)} and ${className(rule.scope.b)}`
    : rule.scope.kind === 'layers' ? `on ${layers(rule.scope.layers)}` : `in an area on ${layers(rule.scope.layers)}`;
  return `${what[0].toUpperCase()}${what.slice(1)} · ${where}`;
}
