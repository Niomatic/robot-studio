import { projectForBoard } from '../../boards';
import { isSupplyNet } from '../../pcb';
import { pcbConfiguration } from '../../pcbConfiguration';
import type { PcbNetClasses } from '../../pcbNetClasses';
import type { ModuleLookup, Project } from '../../types';

/** Explicit sample assignments preserve its existing logic-power and control routing. */
export function h1PcbNetClasses(project: Project, lookup: ModuleLookup): PcbNetClasses {
  const board = projectForBoard(project), { rules } = pcbConfiguration(board.pcb);
  return {
    classes: [
      { id: 'POWER', name: 'Logic power', minWidth: rules.powerWidth, trackWidth: rules.powerWidth, maxWidth: 2, clearance: rules.clearance },
      { id: 'CONTROL', name: 'Control and data', minWidth: .2, trackWidth: rules.signalWidth, maxWidth: .5, clearance: rules.clearance },
    ],
    assignments: board.nets.map((net) => ({ netId: net.id, classId: isSupplyNet(board, lookup, net) ? 'POWER' : 'CONTROL' })),
  };
}
