import { boardCircuit, type DrcFinding } from '@core/boardCircuit';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleLookup, Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { nativeBoardDrc } from '../kicad/boardDrc';
import { addedNativeFindings } from '../pns/nativeDrc';
import { needsNativeFill } from '../zones/provider';
import { hasNativeRules } from '@core/pcbScopedRules';

/** Local connectivity checks remain; scoped native rules decide paired copper clearances. */
export async function checkBoardCopper(project: Project, lookup: ModuleLookup, eda: EdaApi, toolsDir?: string, refill = true): Promise<DrcFinding[]> {
  const circuit = boardCircuit(project, lookup);
  const { rules, routing } = pcbConfiguration(project.pcb);
  const regions = needsNativeFill(project.pcb);
  if (!routing?.pairs.length && !regions && !hasNativeRules(project.pcb)) return eda.check(circuit, project.pcb);
  const clearance = Math.min(rules.clearance, ...(project.pcb.netClasses?.classes ?? []).map((rule) => rule.clearance), ...(routing?.pairs ?? []).flatMap((pair) => [pair.gap, pair.viaGap]));
  // tscircuit has one copper threshold; native DRC enforces every saved pair and foreign net.
  const localCircuit = circuit.map((item) => item.type === 'pcb_board' ? { ...item, min_trace_to_pad_edge_clearance: clearance, min_pad_edge_to_pad_edge_clearance: clearance } : item);
  // The trace-only checker cannot recognize an endpoint connected through native plane copper.
  const localCheck = regions ? eda.checkGeometry(localCircuit, project.pcb).then((findings) => findings.map(({ identity: _identity, ...finding }) => finding)) : eda.check(localCircuit, project.pcb);
  const [local, native] = await Promise.all([localCheck, nativeBoardDrc(project, lookup, eda, { toolsDir, refill })]);
  const findings: DrcFinding[] = regions ? native.findings.map((finding) => ({ kind: finding.code, message: finding.message, severity: finding.severity, ...(finding.items[0] ? { at: [+(finding.items[0].at[0] - native.origin[0]).toFixed(6), +(finding.items[0].at[1] - native.origin[1]).toFixed(6)] as [number, number] } : {}) })) : addedNativeFindings([], native.findings, native.origin);
  return [...local, ...findings];
}
