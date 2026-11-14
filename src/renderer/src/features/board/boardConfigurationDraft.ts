import { pcbConfiguration, DEFAULT_PCB_STACKUP, PCB_RULE_KEYS, type PcbConfigurationPatch, type PcbMountingHole, type PcbRuleOverrides, type PcbStackup } from '@core/pcbConfiguration';
import type { Pcb } from '@core/types';
import type { PcbEngineeringSpec } from '@core/pcbEngineeringSpec';

export interface BoardConfigurationDraft { width: number; height: number; stackup: Required<PcbStackup>; rules: PcbRuleOverrides; holes: PcbMountingHole[]; engineering: PcbEngineeringSpec | null }

export function boardConfigurationDraft(pcb: Pcb): BoardConfigurationDraft {
  const config = pcbConfiguration(pcb);
  return { width: pcb.width, height: pcb.height, stackup: { ...config.stackup }, rules: Object.fromEntries(PCB_RULE_KEYS.map((key) => [key, config.rules[key]])) as unknown as PcbRuleOverrides, holes: structuredClone(config.holes), engineering: structuredClone(config.engineering) };
}

function editedFields<T extends object>(before: T, after: T) {
  const change: Partial<T> = {}, expected: Partial<T> = {};
  for (const key of Object.keys(before) as (keyof T)[]) if (before[key] !== after[key]) { change[key] = after[key]; expected[key] = before[key]; }
  return { change, expected };
}

/** Compare only edited fields, allowing other agents to change unrelated board settings. */
export function boardConfigurationChanges(before: BoardConfigurationDraft, after: BoardConfigurationDraft) {
  const configuration: PcbConfigurationPatch = {}, expected: PcbConfigurationPatch = {};
  for (const key of ['width', 'height'] as const) if (before[key] !== after[key]) { configuration[key] = after[key]; expected[key] = before[key]; }
  for (const key of ['stackup', 'rules'] as const) {
    const difference = editedFields(before[key], after[key]);
    if (Object.keys(difference.change).length) { Object.assign(configuration, { [key]: difference.change }); Object.assign(expected, { [key]: difference.expected }); }
  }
  if (JSON.stringify(before.holes) !== JSON.stringify(after.holes)) { configuration.holes = structuredClone(after.holes); expected.holes = structuredClone(before.holes); }
  if (JSON.stringify(before.engineering) !== JSON.stringify(after.engineering)) { configuration.engineering = structuredClone(after.engineering); expected.engineering = structuredClone(before.engineering); }
  return Object.keys(configuration).length ? { configuration, expected } : null;
}

export function boardConfigurationError(pcb: Pcb, before: BoardConfigurationDraft, draft: BoardConfigurationDraft): string | null {
  const patch = boardConfigurationChanges(before, draft)?.configuration ?? {};
  const candidate: Pcb = { ...pcb, width: patch.width ?? pcb.width, height: patch.height ?? pcb.height, stackup: { ...DEFAULT_PCB_STACKUP, ...pcb.stackup, ...patch.stackup }, rules: { ...pcb.rules, ...patch.rules }, ...(patch.holes !== undefined ? { holes: patch.holes } : {}) };
  if (patch.engineering === null) delete candidate.engineering;
  else if (patch.engineering !== undefined) candidate.engineering = patch.engineering;
  if (![candidate.width, candidate.height].every((value) => Number.isFinite(value) && value >= 5 && value <= 1000)) return 'Board width and height must be between 5 and 1000 mm.';
  try { pcbConfiguration(candidate); return null; }
  catch (cause) { return (cause as Error).message; }
}
