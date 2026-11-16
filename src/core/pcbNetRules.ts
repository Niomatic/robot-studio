import { isSupplyNet } from './pcb';
import { pcbConfiguration } from './pcbConfiguration';
import type { ModuleLookup, Project } from './types';

export interface PcbNetRules {
  classId?: string;
  trackWidth: number; minWidth: number; maxWidth: number; clearance: number;
  viaDrill: number; viaDiameter: number;
}

/** The supplied project is one physical board, as with pcbPads and routeRequest. */
export function pcbNetRules(project: Project, lookup: ModuleLookup, netId: string): PcbNetRules {
  const net = project.nets.find((net) => net.id === netId);
  if (!net) throw new Error(`Net ${netId} is not on this board.`);
  const { rules, netClasses } = pcbConfiguration(project.pcb);
  const assigned = netClasses?.assignments.find((assignment) => assignment.netId === netId);
  const selected = assigned && netClasses!.classes.find((netClass) => netClass.id === assigned.classId);
  if (assigned && !selected) throw new Error(`Net ${netId} refers to an unknown net class.`);
  const fallback = isSupplyNet(project, lookup, net) ? rules.powerWidth : rules.signalWidth;
  return selected ? {
    classId: selected.id, trackWidth: selected.trackWidth, minWidth: selected.minWidth, maxWidth: selected.maxWidth, clearance: selected.clearance,
    viaDrill: selected.viaDrill ?? rules.viaDrill, viaDiameter: selected.viaDiameter ?? rules.viaDiameter,
  } : { trackWidth: fallback, minWidth: fallback, maxWidth: 10, clearance: rules.clearance, viaDrill: rules.viaDrill, viaDiameter: rules.viaDiameter };
}

/** A foreign copper contact must satisfy both nets; explicit pair exceptions are separate. */
export function pcbNetClearance(project: Project, lookup: ModuleLookup, netA?: string | null, netB?: string | null): number {
  const fallback = pcbConfiguration(project.pcb).rules.clearance;
  return Math.max(netA == null ? fallback : pcbNetRules(project, lookup, netA).clearance, netB == null ? fallback : pcbNetRules(project, lookup, netB).clearance);
}
