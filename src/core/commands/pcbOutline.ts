import { boardById, boardLayout } from '../boards';
import { pcbConfiguration } from '../pcbConfiguration';
import { normalizePcbGraphic } from '../pcbGraphics';
import { movePcbContents } from '../pcbMove';
import { fitPcbOutline, normalizePcbOutline, type PcbOutline } from '../pcbOutline';
import type { Project, Vec2 } from '../types';

/**
 * The board's outline — the cut a board house routes, KiCad's Edge.Cuts — set as one Undo step (brief 161): a rectangle
 * with its corners rounded, or an outline of its own drawn anywhere, each corner with its own radius, and its cutouts.
 * An outline of its own makes the board's box: when that box no longer starts at the board's origin, everything on the
 * board moves with the outline, so that nothing moves on it. `null` makes the board its plain rectangle again.
 */
export type PcbOutlineCommand = { type: 'pcb.outline.set'; outline: unknown; expected?: PcbOutline | null; projectId?: string; boardId?: string };

export function applyPcbOutlineCommand(project: Project, command: PcbOutlineCommand): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the outline was set. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  if (command.expected !== undefined && JSON.stringify(pcb.outline ?? null) !== JSON.stringify(command.expected)) throw new Error('The board\'s outline changed since it was read. Refresh the board.');
  let shift: Vec2 = [0, 0];
  if (command.outline === null) delete pcb.outline;
  else if (command.outline && typeof command.outline === 'object' && 'points' in command.outline) {
    const fitted = fitPcbOutline(command.outline);
    shift = fitted.shift;
    movePcbContents(pcb, shift);
    pcb.width = fitted.width; pcb.height = fitted.height; pcb.outline = fitted.outline;
  } else {
    const outline = normalizePcbOutline(command.outline, pcb.width, pcb.height);
    if (Object.keys(outline).length) pcb.outline = outline; else delete pcb.outline;
  }
  // What lies on the board must still lie on its box: its mounting holes, its silkscreen and mask.
  try {
    pcbConfiguration(pcb);
    for (const graphic of pcb.graphics ?? []) normalizePcbGraphic(graphic, pcb);
  } catch (cause) { throw new Error(`The board cannot take this outline: ${cause instanceof Error ? cause.message : cause}`); }
  return { boardId, width: pcb.width, height: pcb.height, shift, outline: pcb.outline ?? null };
}
