import { runChecks } from '@core/checks';
import type { Issue, ModuleLookup, Project } from '@core/types';
import type { PcbEngineeringReport } from '@core/pcbEngineering';
import type { KicadFinding } from './report';

export interface FabricationReadiness {
  ready: boolean;
  processReady: boolean;
  electricalReady: boolean;
  hardwareValidated: false;
  checks: { id: string; passed: boolean; message: string }[];
  issues: Issue[];
  limitations: string[];
}

/** Machine evidence is a review gate, not permission to infer unmodelled electrical ratings. */
export function fabricationReadiness(system: Project, lookup: ModuleLookup, input: { drc: KicadFinding[]; erc: KicadFinding[]; sourceErc: KicadFinding[]; engineering?: PcbEngineeringReport; unrouted: number; footprintsVerified: boolean }): FabricationReadiness {
  const issues = runChecks(system, lookup).filter((issue) => issue.severity !== 'info' && (/^net\./.test(issue.code) || ['module.missing', 'part.unpowered', 'part.no_ground'].includes(issue.code)));
  const checks = [
    { id: 'native-drc', passed: input.drc.length === 0, message: 'Native copper, clearance, courtyard, library and schematic parity checks; excluded findings also block release.' },
    { id: 'carrier-erc', passed: input.erc.length === 0, message: 'Native ERC of actual carrier mating contacts, including intentional unused contacts.' },
    { id: 'unrouted', passed: input.unrouted === 0, message: `${input.unrouted} physical carrier connection(s) remain unrouted.` },
    { id: 'footprints', passed: input.footprintsVerified, message: 'Every mounted carrier interface has explicit physical pads and manufacturer provenance.' },
    { id: 'source-erc', passed: input.sourceErc.length === 0, message: 'Native ERC of the complete electrical system, retaining off-board power and harness endpoints.' },
    { id: 'system-electrical', passed: issues.length === 0, message: 'Whole-system source voltage, source conflicts, required power and ground checks.' },
    { id: 'engineering', passed: input.engineering?.ok === true, message: input.engineering ? `${input.engineering.summary.failed} actual trace/via/pad screening failure(s); ${input.engineering.issues.filter((issue) => issue.severity === 'error').length} engineering error(s). Physical acceptance remains required.` : 'Define PCB engineering assumptions and current budgets before this package is ready for electrical review.' },
  ];
  const processReady = checks.slice(0, 4).every((check) => check.passed), electricalReady = issues.length === 0 && input.sourceErc.length === 0 && input.engineering?.ok === true;
  return { ready: processReady && electricalReady, processReady, electricalReady, hardwareValidated: false, checks, issues, limitations: [
    'These checks do not certify connector current, copper temperature rise, protection, EMI or battery safety. Review the documented source ratings and assembly before ordering.',
    'Equal-gap FR4 is a generic stack; confirm its actual materials and layer thicknesses with the chosen fabricator.',
  ] };
}
