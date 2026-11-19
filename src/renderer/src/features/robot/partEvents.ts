import type { ThreeEvent } from '@react-three/fiber';
import { useApp } from '@/state/store';
import { openRobotMenu } from '@/features/robot/RobotMenu';

/** What a part in the 3D view answers to, however it is drawn — by itself, or as one copy in a batch. */

/** A click picks the part (`also` first: what else the click does) — unless the cursor travelled between press and release: that was a drag, not a pick. */
export function pickPart(e: ThreeEvent<MouseEvent>, id: string, also?: () => void): void {
  if (e.delta > 3) return;
  e.stopPropagation();
  also?.();
  useApp.getState().select([id], e.shiftKey || e.ctrlKey);
}

/** A double-click asks for the part's details. */
export function openPart(e: ThreeEvent<MouseEvent>, id: string): void {
  e.stopPropagation();
  // Control mode shows the robot but not the panel: nothing to open there.
  if (useApp.getState().workspace === 'controls') return;
  useApp.getState().select([id]);
  useApp.getState().setDetails(true);
}

/** A right-click asks for the part's menu — not the end of a right-drag, which moves the view. */
export function menuPart(e: ThreeEvent<MouseEvent>, id: string): void {
  if (e.delta > 3) return;
  e.stopPropagation();
  openRobotMenu(e.nativeEvent.clientX, e.nativeEvent.clientY, { part: id });
}
