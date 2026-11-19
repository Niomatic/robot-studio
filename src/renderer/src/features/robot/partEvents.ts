import type { ThreeEvent } from '@react-three/fiber';
import { isInside } from '@core/assembly';
import { boardCarriers, boardOfRobotPart } from '@core/boardModule';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { openRobotMenu } from '@/features/robot/RobotMenu';

/** What a part in the 3D view answers to, however it is drawn — by itself, or as one copy in a batch. */

/**
 * The part a click on `id` is about. A circuit board and what sits on it are one component in the robot (brief 189): a part a
 * board carries is its board — except in a window that shows that part by itself, or a piece of the robot its board is not in.
 * `board` is the PCB the result is made from, when it is a circuit board.
 */
export function pickedAs(id: string): { id: string; board?: string } {
  const project = useApp.getState().project, view = client.view;
  if (!project || (view && 'part' in view)) return { id };
  const carrier = boardCarriers(project).get(id), holder = carrier ? project.parts.find((p) => p.id === carrier) : undefined;
  const part = holder && (!view || !('assembly' in view) || isInside(project, holder, view.assembly)) ? holder : project.parts.find((p) => p.id === id);
  const board = part && boardOfRobotPart(project, part);
  return { id: part?.id ?? id, ...(board ? { board } : {}) };
}

/** A click picks the part (`also` first: what else the click does) — unless the cursor travelled between press and release: that was a drag, not a pick. */
export function pickPart(e: ThreeEvent<MouseEvent>, id: string, also?: () => void): void {
  if (e.delta > 3) return;
  e.stopPropagation();
  also?.();
  useApp.getState().select([pickedAs(id).id], e.shiftKey || e.ctrlKey);
}

/** A double-click asks for the part's details — a circuit board's: the PCB place, where it is designed (brief 189). */
export function openPart(e: ThreeEvent<MouseEvent>, id: string): void {
  e.stopPropagation();
  // Control mode shows the robot but not the panel: nothing to open there.
  if (useApp.getState().workspace === 'controls') return;
  const picked = pickedAs(id);
  if (picked.board) return useApp.getState().openPcb(picked.board);
  useApp.getState().select([picked.id]);
  useApp.getState().setDetails(true);
}

/** A right-click asks for the part's menu — not the end of a right-drag, which moves the view. */
export function menuPart(e: ThreeEvent<MouseEvent>, id: string): void {
  if (e.delta > 3) return;
  e.stopPropagation();
  openRobotMenu(e.nativeEvent.clientX, e.nativeEvent.clientY, { part: pickedAs(id).id });
}
