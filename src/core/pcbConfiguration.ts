import type { Pcb, Vec2 } from './types';
import { normalizePcbEngineering, type PcbEngineeringSpec } from './pcbEngineeringSpec';
import { normalizePcbRoutingRules, type PcbRoutingRules } from './pcbRoutingRules';
import { normalizePcbNetClasses, type PcbNetClasses } from './pcbNetClasses';
import { pcbUnits, type PcbUnits } from './pcbUnits';

export const PCB_COPPER_LAYERS = ['top', 'inner1', 'inner2', 'inner3', 'inner4', 'bottom'] as const;
export type PcbCopperLayer = typeof PCB_COPPER_LAYERS[number];
/** The colours board houses make the mask in (JLCPCB, PCBWay: green, blue, red, black, purple, white, yellow). */
export const PCB_MASK_COLORS = ['green', 'blue', 'red', 'black', 'purple', 'white', 'yellow'] as const;
export const MAX_PCB_COORDINATE = 100000;
export type PcbMaskColor = typeof PCB_MASK_COLORS[number];
export interface PcbStackup { copperLayers: 2 | 4 | 6; thickness: number; copperThickness?: number; solderMaskColor?: PcbMaskColor }
export interface PcbRuleOverrides { signalWidth: number; powerWidth: number; clearance: number; edgeClearance: number; viaDrill: number; viaDiameter: number }
export interface PcbMountingHole { id: string; at: Vec2; diameter: number }
export const DEFAULT_PCB_STACKUP: Required<PcbStackup> = { copperLayers: 2, thickness: 1.6, copperThickness: 0.035, solderMaskColor: 'green' };
export const DEFAULT_PCB_RULES = { signalWidth: 0.25, powerWidth: 0.6, clearance: 0.2, edgeClearance: 0.5, padDrill: 1, padDiameter: 1.7, viaDrill: 0.4, viaDiameter: 0.8, thickness: 1.6 };
export const PCB_RULE_KEYS = ['signalWidth', 'powerWidth', 'clearance', 'edgeClearance', 'viaDrill', 'viaDiameter'] as const;
const STACK_KEYS = ['copperLayers', 'thickness', 'copperThickness', 'solderMaskColor'];

function object(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} has unsupported fields or is not an object.`);
}
function range(value: unknown, min: number, max: number, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max} mm.`);
}

/** Generic FR4 stack; dielectric gaps are equal, not a fabricator-qualified impedance stack. */
export function pcbConfiguration(pcb: Pcb) {
  range(pcb.width, 5, 1000, 'Board width'); range(pcb.height, 5, 1000, 'Board height');
  if (pcb.stackup !== undefined) object(pcb.stackup, STACK_KEYS, 'PCB stackup');
  if (pcb.rules !== undefined) object(pcb.rules, PCB_RULE_KEYS, 'PCB rules');
  const stackup = { ...DEFAULT_PCB_STACKUP, ...pcb.stackup } as Required<PcbStackup>;
  if (![2, 4, 6].includes(stackup.copperLayers)) throw new Error('PCB copperLayers must be 2, 4 or 6.');
  range(stackup.thickness, 0.4, 6, 'Board thickness');
  range(stackup.copperThickness, 0.009, 0.2, 'Copper thickness per layer');
  if ((stackup.thickness - stackup.copperLayers * stackup.copperThickness) / (stackup.copperLayers - 1) < 0.05) throw new Error('The stack needs at least 0.05 mm dielectric between each copper layer.');
  if (!PCB_MASK_COLORS.includes(stackup.solderMaskColor)) throw new Error('Unsupported solder mask color.');
  const rules = { ...DEFAULT_PCB_RULES, ...pcb.rules, thickness: stackup.thickness };
  for (const key of ['signalWidth', 'powerWidth'] as const) range(rules[key], 0.1, 10, key);
  range(rules.clearance, 0.1, 5, 'Copper clearance');
  range(rules.edgeClearance, 0.1, 10, 'Board edge clearance');
  range(rules.viaDrill, 0.2, 3, 'Via drill');
  range(rules.viaDiameter, .4, 5, 'Via diameter');
  if (rules.viaDiameter - rules.viaDrill < .2 - 1e-9) throw new Error('Via diameter must be at least 0.2 mm larger than its drill.');
  const copperLayers: PcbCopperLayer[] = ['top', ...PCB_COPPER_LAYERS.slice(1, stackup.copperLayers - 1), 'bottom'];
  for (const trace of pcb.traces) if (!copperLayers.includes(trace.layer)) throw new Error(`Trace ${trace.id} uses disabled copper layer ${trace.layer}. Move or remove that copper before reducing the stack.`);
  if (pcb.holes !== undefined && (!Array.isArray(pcb.holes) || pcb.holes.length > 128)) throw new Error('PCB mounting holes must be a list of at most 128 holes.');
  const holes: PcbMountingHole[] = [], ids = new Set<string>();
  for (const hole of pcb.holes ?? []) {
    object(hole, ['id', 'at', 'diameter'], 'Mounting hole');
    if (typeof hole.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(hole.id) || ids.has(hole.id)) throw new Error('Each mounting hole needs a unique stable ID.');
    range(hole.diameter, 0.3, 50, 'Mounting hole diameter');
    if (!Array.isArray(hole.at) || hole.at.length !== 2 || !hole.at.every(Number.isFinite)) throw new Error('Mounting hole at must be [x, y] in board mm.');
    const [x, y] = hole.at, r = hole.diameter / 2;
    if (x < r || y < r || x + r > pcb.width || y + r > pcb.height) throw new Error(`Mounting hole ${hole.id} must lie completely inside the board outline.`);
    if (holes.some((other) => Math.hypot(other.at[0] - x, other.at[1] - y) < (other.diameter + hole.diameter) / 2 + 0.01)) throw new Error(`Mounting hole ${hole.id} overlaps another hole; slots are not supported.`);
    holes.push({ id: hole.id, at: [x, y], diameter: hole.diameter }); ids.add(hole.id);
  }
  const engineering = pcb.engineering === undefined ? null : normalizePcbEngineering(pcb.engineering);
  const routing = pcb.routing === undefined ? null : normalizePcbRoutingRules(pcb.routing);
  const netClasses = pcb.netClasses === undefined ? undefined : normalizePcbNetClasses(pcb.netClasses);
  return { stackup, rules, copperLayers, holes, engineering, routing, ...(netClasses ? { netClasses } : {}), units: pcbUnits(pcb) };
}

/** Keep presentation changes out of native geometry/cache identities, including legacy boards. */
export function pcbPhysicalConfiguration(pcb: Pcb) {
  const { units: _units, ...physical } = pcbConfiguration(pcb);
  // The mask's colour is no copper either: held at the default, so a fill or a route made before it changes stays current.
  return { ...physical, stackup: { ...physical.stackup, solderMaskColor: DEFAULT_PCB_STACKUP.solderMaskColor } };
}

/** The ink a board house prints on a mask of this colour: black on white, white on every other. */
export const silkInkOn = (mask: PcbMaskColor): 'white' | 'black' => mask === 'white' ? 'black' : 'white';

export type PcbConfiguration = ReturnType<typeof pcbConfiguration>;
export interface PcbConfigurationPatch { width?: number; height?: number; units?: PcbUnits; stackup?: Partial<PcbStackup>; rules?: Partial<PcbRuleOverrides>; holes?: PcbMountingHole[]; engineering?: PcbEngineeringSpec | null; routing?: PcbRoutingRules | null; netClasses?: PcbNetClasses | null }

/** Shared trust-boundary validation for commands and saved documents. */
export function validatePcbConfigurationPatch(value: unknown): asserts value is PcbConfigurationPatch {
  object(value, ['width', 'height', 'units', 'stackup', 'rules', 'holes', 'engineering', 'routing', 'netClasses'], 'PCB configuration patch');
  if ('units' in value) pcbUnits({ units: value.units as PcbUnits });
  if (!Object.keys(value).length) throw new Error('PCB configuration patch is empty.');
  if (value.stackup !== undefined) object(value.stackup, STACK_KEYS, 'PCB stackup patch');
  if (value.rules !== undefined) object(value.rules, PCB_RULE_KEYS, 'PCB rule patch');
  if (value.engineering !== undefined && value.engineering !== null) normalizePcbEngineering(value.engineering);
  if (value.routing !== undefined && value.routing !== null) normalizePcbRoutingRules(value.routing);
  if (value.netClasses !== undefined && value.netClasses !== null) normalizePcbNetClasses(value.netClasses);
  for (const key of ['width', 'height'] as const) if (value[key] !== undefined) range(value[key], 5, 1000, `Board ${key}`);
}
