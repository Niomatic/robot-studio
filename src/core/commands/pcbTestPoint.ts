import { boardById, projectForBoard } from '../boards';
import { TEST_POINT_SMD, TEST_POINT_THT } from '../catalog/testPoints';
import type { Command, CommandOutcome } from '../commands';
import type { ModuleLookup, PcbSide, Project, Vec2 } from '../types';

/** A test point on a net, where it is wanted on the board (brief 159): added, wired and placed as one Undo step. */
export type PcbTestPointCommand = { type: 'pcb.testpoint.add'; net: string; at: Vec2; kind?: 'smd' | 'tht'; side?: PcbSide; projectId?: string; boardId?: string };

export function addTestPoint(project: Project, command: PcbTestPointCommand, library: ModuleLookup, apply: (project: Project, command: Command, library: ModuleLookup) => CommandOutcome): CommandOutcome {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the test point was added. Refresh the board.');
  if (command.kind !== undefined && command.kind !== 'smd' && command.kind !== 'tht') throw new Error('A test point is smd (a pad) or tht (a plated hole).');
  const boardId = boardById(project, command.boardId).id, local = projectForBoard(project, boardId);
  const net = local.nets.find((item) => item.id === command.net || item.name === command.net);
  if (!net) throw new Error(`No net ${command.net} on this board.`);
  const side = command.side ?? 'top';
  if (command.kind === 'tht' && side !== 'top' && side !== 'bottom') throw new Error('A test point sits on the top or the bottom.');
  let step = apply(project, { type: 'part.add', moduleId: command.kind === 'tht' ? TEST_POINT_THT : TEST_POINT_SMD, name: `Test point · ${net.name}`, boardId } as Command, library);
  const partId = String(step.result.id);
  step = apply(step.project, { type: 'net.connect', pins: [{ partId, pinId: '1' }], net: net.id } as Command, library);
  step = apply(step.project, { type: 'pcb.place', boardId, partId, x: command.at[0], y: command.at[1], rotation: 0, side, expected: null } as Command, library);
  return { project: step.project, result: { partId, net: net.name, boardId } };
}
