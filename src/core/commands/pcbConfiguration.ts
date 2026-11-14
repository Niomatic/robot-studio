import { boardById, boardLayout } from '../boards';
import { pcbConfiguration, validatePcbConfigurationPatch, type PcbConfigurationPatch } from '../pcbConfiguration';
import type { Project } from '../types';

export interface PcbConfigurationCommand {
  type: 'pcb.configure';
  boardId?: string;
  projectId?: string;
  configuration: PcbConfigurationPatch;
  /** Only edited fields are compared, so another agent may change unrelated settings. */
  expected?: PcbConfigurationPatch;
}

export function applyPcbConfigurationCommand(project: Project, command: PcbConfigurationCommand): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed while PCB settings were open. Reopen board setup.');
  validatePcbConfigurationPatch(command.configuration);
  const target = boardById(project, command.boardId), pcb = boardLayout(project, target.id);
  const before = pcbConfiguration(pcb), patch = command.configuration;
  if (command.expected !== undefined) {
    validatePcbConfigurationPatch(command.expected);
    const actual = { width: pcb.width, height: pcb.height, stackup: before.stackup, rules: before.rules, holes: before.holes, engineering: before.engineering };
    for (const key of Object.keys(command.expected) as (keyof PcbConfigurationPatch)[]) {
      if (patch[key] === undefined) throw new Error(`Expected PCB ${key} must also be edited.`);
      const expected = command.expected[key];
      if (key === 'stackup' || key === 'rules') {
        for (const field of Object.keys(expected!)) {
          if ((patch[key] as Record<string, unknown>)[field] === undefined) throw new Error(`Expected PCB ${key}.${field} must also be edited.`);
          if ((actual[key] as unknown as Record<string, unknown>)[field] !== (expected as Record<string, unknown>)[field]) throw new Error(`PCB ${key}.${field} changed since it was read. Reopen board setup.`);
        }
      } else {
        const canonical = key === 'holes' ? pcbConfiguration({ ...pcb, holes: expected as typeof pcb.holes }).holes
          : key === 'engineering' && expected !== null ? pcbConfiguration({ ...pcb, engineering: expected as typeof pcb.engineering }).engineering : expected;
        if (JSON.stringify(actual[key]) !== JSON.stringify(canonical)) throw new Error(`PCB ${key} changed since it was read. Reopen board setup.`);
      }
    }
  }
  const candidate = { ...pcb, ...(patch.width !== undefined ? { width: patch.width } : {}), ...(patch.height !== undefined ? { height: patch.height } : {}), ...(patch.stackup ? { stackup: { ...before.stackup, ...patch.stackup } } : {}), ...(patch.rules ? { rules: { ...pcb.rules, ...patch.rules } } : {}), ...(patch.holes !== undefined ? { holes: structuredClone(patch.holes) } : {}) };
  if (patch.engineering === null) delete candidate.engineering;
  else if (patch.engineering !== undefined) candidate.engineering = structuredClone(patch.engineering);
  const resolved = pcbConfiguration(candidate);
  Object.assign(pcb, candidate);
  if (patch.engineering === null) delete pcb.engineering;
  return { boardId: target.id, width: pcb.width, height: pcb.height, ...resolved };
}
