import { boardById, boardLayout, projectForBoard } from '../boards';
import { normalizePcbRoutingRules, validatePcbRoutingReferences } from '../pcbRoutingRules';
import { pcbConfiguration, validatePcbConfigurationPatch, type PcbConfigurationPatch } from '../pcbConfiguration';
import type { Project } from '../types';
import { normalizePcbZones } from '../pcbZones';
import { normalizePcbNetClasses, validatePcbNetClassReferences } from '../pcbNetClasses';
import { explicitPcbStackup, mergePcbStackup, STACK_SPEC_KEYS } from '../pcbStack';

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
    // The stack is compared layer by layer as it is worked out, whether the board wrote its layers or not (brief 156).
    const actual = { width: pcb.width, height: pcb.height, units: before.units, stackup: explicitPcbStackup(before.stackup), rules: before.rules, holes: before.holes, engineering: before.engineering, routing: before.routing, netClasses: before.netClasses ?? null };
    for (const key of Object.keys(command.expected) as (keyof PcbConfigurationPatch)[]) {
      if (patch[key] === undefined) throw new Error(`Expected PCB ${key} must also be edited.`);
      const expected = command.expected[key];
      if (key === 'stackup' || key === 'rules') {
        for (const field of Object.keys(expected!)) {
          if ((patch[key] as Record<string, unknown>)[field] === undefined) throw new Error(`Expected PCB ${key}.${field} must also be edited.`);
          if (JSON.stringify((actual[key] as unknown as Record<string, unknown>)[field]) !== JSON.stringify((expected as Record<string, unknown>)[field])) throw new Error(`PCB ${key}.${field} changed since it was read. Reopen board setup.`);
        }
      } else {
        const canonical = key === 'holes' ? pcbConfiguration({ ...pcb, holes: expected as typeof pcb.holes }).holes
          : key === 'engineering' && expected !== null ? pcbConfiguration({ ...pcb, engineering: expected as typeof pcb.engineering }).engineering
          : key === 'routing' && expected !== null ? normalizePcbRoutingRules(expected)
          : key === 'netClasses' && expected !== null ? normalizePcbNetClasses(expected) : expected;
        if (JSON.stringify(actual[key]) !== JSON.stringify(canonical)) throw new Error(`PCB ${key} changed since it was read. Reopen board setup.`);
      }
    }
  }
  const candidate = { ...pcb, ...(patch.width !== undefined ? { width: patch.width } : {}), ...(patch.height !== undefined ? { height: patch.height } : {}), ...(patch.stackup ? { stackup: mergePcbStackup({ copperLayers: before.stackup.copperLayers, thickness: before.stackup.thickness, copperThickness: before.stackup.copperThickness, solderMaskColor: before.stackup.solderMaskColor, ...Object.fromEntries(STACK_SPEC_KEYS.filter((key) => pcb.stackup?.[key] !== undefined).map((key) => [key, pcb.stackup![key]])) }, patch.stackup as Record<string, unknown>) as unknown as typeof pcb.stackup } : {}), ...(patch.rules ? { rules: { ...pcb.rules, ...patch.rules } } : {}), ...(patch.holes !== undefined ? { holes: structuredClone(patch.holes) } : {}) };
  if (patch.units !== undefined) candidate.units = patch.units;
  if (patch.engineering === null) delete candidate.engineering;
  else if (patch.engineering !== undefined) candidate.engineering = structuredClone(patch.engineering);
  if (patch.routing === null) delete candidate.routing;
  else if (patch.routing !== undefined) {
    candidate.routing = normalizePcbRoutingRules(patch.routing);
    validatePcbRoutingReferences(candidate.routing, projectForBoard(project, target.id).nets.map((net) => net.id));
  }
  if (patch.netClasses === null) delete candidate.netClasses;
  else if (patch.netClasses !== undefined) {
    candidate.netClasses = normalizePcbNetClasses(patch.netClasses);
    validatePcbNetClassReferences(candidate.netClasses, projectForBoard(project, target.id).nets.map((net) => net.id));
  }
  const resolved = pcbConfiguration(candidate);
  normalizePcbZones(candidate, projectForBoard(project, target.id).nets.map((net) => net.id));
  Object.assign(pcb, candidate);
  if (patch.engineering === null) delete pcb.engineering;
  if (patch.routing === null) delete pcb.routing;
  if (patch.netClasses === null) delete pcb.netClasses;
  return { boardId: target.id, width: pcb.width, height: pcb.height, ...resolved };
}
