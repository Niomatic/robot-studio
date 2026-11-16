import { expect, it, vi } from 'vitest';
import { fixtureLookup } from '../kicad/fixture';
import { electricalFixture } from '../kicad/fixture';
import { zoneFixture } from '../zones/fixture';
import type { BoardService } from '../board/BoardService';
import { BoardAnalyzer } from './BoardAnalyzer';

it('checks region-only boards and preserves native warning severity for agents and UI', async () => {
  const project = zoneFixture();
  expect(project.pcb.traces).toHaveLength(0);
  const check = vi.fn(async () => [{ kind: 'kicad.drc.silk_overlap', severity: 'warning' as const, message: 'Silkscreen overlap', at: [3, 4] as [number, number] }, { kind: 'kicad.drc.items_not_allowed', severity: 'error' as const, message: 'Pad inside keepout' }]);
  const issues = await new BoardAnalyzer({ check } as unknown as BoardService).analyze(project, fixtureLookup(project));
  expect(check).toHaveBeenCalledOnce();
  expect(issues).toMatchObject([{ severity: 'warning', boardId: 'PCB1', board: [3, 4] }, { severity: 'error', boardId: 'PCB1' }]);
});

it('checks class-constrained placed pads even before any tracks or zones exist', async () => {
  const project = electricalFixture();
  project.pcb.traces = [];
  project.pcb.netClasses = { classes: [{ id: 'DATA', name: 'Control', minWidth: .2, trackWidth: .25, maxWidth: .5, clearance: .4 }], assignments: [{ netId: project.nets[0].id, classId: 'DATA' }] };
  const check = async () => [{ kind: 'kicad.drc.clearance', message: 'Class clearance between pads', severity: 'error' as const }];
  expect(await new BoardAnalyzer({ check } as unknown as BoardService).analyze(project, fixtureLookup(project))).toMatchObject([{ code: 'pcb.kicad.drc.clearance', boardId: 'PCB1' }]);
});
