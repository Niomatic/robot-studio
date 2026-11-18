import { pcbConfiguration, PCB_RULE_KEYS, type PcbConfigurationPatch, type PcbMountingHole, type PcbRuleOverrides, type PcbStackup } from '@core/pcbConfiguration';
import { explicitPcbStackup, mergePcbStackup, STACK_SPEC_KEYS } from '@core/pcbStack';
import type { Pcb } from '@core/types';
import type { PcbEngineeringSpec } from '@core/pcbEngineeringSpec';
import type { PcbNetClasses } from '@core/pcbNetClasses';
import type { PcbUnits } from '@core/pcbUnits';
import { normalizePcbOutline, type PcbOutline } from '@core/pcbOutline';

/** The stack is drafted with every layer written out (brief 156): what the Layer stack page edits row by row. */
export type StackupDraft = ReturnType<typeof explicitPcbStackup>;
export interface BoardConfigurationDraft { width: number; height: number; units: PcbUnits; stackup: StackupDraft; rules: PcbRuleOverrides; holes: PcbMountingHole[]; engineering: PcbEngineeringSpec | null; netClasses: PcbNetClasses | null; outline: PcbOutline | null }

export function boardConfigurationDraft(pcb: Pcb): BoardConfigurationDraft {
  const config = pcbConfiguration(pcb);
  return { width: pcb.width, height: pcb.height, units: config.units, stackup: explicitPcbStackup(config.stackup), rules: Object.fromEntries(PCB_RULE_KEYS.map((key) => [key, config.rules[key]])) as unknown as PcbRuleOverrides, holes: structuredClone(config.holes), engineering: structuredClone(config.engineering), netClasses: structuredClone(config.netClasses ?? null), outline: structuredClone(pcb.outline ?? null) };
}

function editedFields<T extends object>(before: T, after: T) {
  const change: Partial<T> = {}, expected: Partial<T> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof T>) if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) { change[key] = after[key]; expected[key] = before[key]; }
  return { change, expected };
}

/** Compare only edited fields, allowing other agents to change unrelated board settings. */
export function boardConfigurationChanges(before: BoardConfigurationDraft, after: BoardConfigurationDraft) {
  const configuration: PcbConfigurationPatch = {}, expected: PcbConfigurationPatch = {};
  for (const key of ['width', 'height', 'units'] as const) if (before[key] !== after[key]) { Object.assign(configuration, { [key]: after[key] }); Object.assign(expected, { [key]: before[key] }); }
  for (const key of ['stackup', 'rules'] as const) {
    const difference = editedFields<object>(before[key], after[key]);
    if (Object.keys(difference.change).length) { Object.assign(configuration, { [key]: difference.change }); Object.assign(expected, { [key]: difference.expected }); }
  }
  if (JSON.stringify(before.holes) !== JSON.stringify(after.holes)) { configuration.holes = structuredClone(after.holes); expected.holes = structuredClone(before.holes); }
  if (JSON.stringify(before.engineering) !== JSON.stringify(after.engineering)) { configuration.engineering = structuredClone(after.engineering); expected.engineering = structuredClone(before.engineering); }
  if (JSON.stringify(before.netClasses) !== JSON.stringify(after.netClasses)) { configuration.netClasses = structuredClone(after.netClasses); expected.netClasses = structuredClone(before.netClasses); }
  // The board's shape (brief 159): its outline goes with a new size, so the server checks the two together.
  if (JSON.stringify(before.outline) !== JSON.stringify(after.outline) || after.outline && (before.width !== after.width || before.height !== after.height)) { configuration.outline = structuredClone(after.outline); expected.outline = structuredClone(before.outline); }
  return Object.keys(configuration).length ? { configuration, expected } : null;
}

export function boardConfigurationCandidate(pcb: Pcb, before: BoardConfigurationDraft, draft: BoardConfigurationDraft): Pcb {
  const patch = boardConfigurationChanges(before, draft)?.configuration ?? {};
  const candidate: Pcb = { ...pcb, width: patch.width ?? pcb.width, height: patch.height ?? pcb.height, ...(patch.units !== undefined ? { units: patch.units } : {}), stackup: patch.stackup ? mergePcbStackup({ ...pcbStackupBase(pcb), ...Object.fromEntries(STACK_SPEC_KEYS.filter((key) => pcb.stackup?.[key] !== undefined).map((key) => [key, pcb.stackup![key]])) }, patch.stackup as Record<string, unknown>) as unknown as PcbStackup : pcb.stackup, rules: { ...pcb.rules, ...patch.rules }, ...(patch.holes !== undefined ? { holes: patch.holes } : {}) };
  if (patch.engineering === null) delete candidate.engineering;
  else if (patch.engineering !== undefined) candidate.engineering = patch.engineering;
  if (patch.netClasses === null) delete candidate.netClasses;
  else if (patch.netClasses !== undefined) candidate.netClasses = patch.netClasses;
  if (patch.outline === null) delete candidate.outline;
  else if (patch.outline !== undefined) candidate.outline = patch.outline;
  return candidate;
}

const pcbStackupBase = (pcb: Pcb) => { const { copperLayers, thickness, copperThickness, solderMaskColor } = pcbConfiguration(pcb).stackup; return { copperLayers, thickness, copperThickness, solderMaskColor }; };

export function boardConfigurationError(pcb: Pcb, before: BoardConfigurationDraft, draft: BoardConfigurationDraft): string | null {
  const candidate = boardConfigurationCandidate(pcb, before, draft);
  if (![candidate.width, candidate.height].every((value) => Number.isFinite(value) && value >= 5 && value <= 1000)) return 'Board width and height must be between 5 and 1000 mm.';
  try { pcbConfiguration(candidate); if (candidate.outline) normalizePcbOutline(candidate.outline, candidate.width, candidate.height); return null; }
  catch (cause) { return (cause as Error).message; }
}
