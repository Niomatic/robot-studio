import { useEffect } from 'react';
import { create } from 'zustand';
import { useCameraPose } from './cameraPose';
import { ViewCube } from './ViewCube';

const useSelector = create<{ open: boolean }>(() => ({ open: false }));

/** Shows or puts away SolidWorks' View Selector (Ctrl+Space): with no argument it switches. */
export const openViewSelector = (open?: boolean): void => useSelector.setState((s) => ({ open: open ?? !s.open }));

/**
 * SolidWorks' View Selector (brief 186): the view cube drawn large around what the view looks at, in its
 * perspective. A click on a face, an edge or a corner looks from there and puts it away; dragging it turns the
 * view. Escape, Ctrl+Space or a click on the view beside it put it away too.
 */
export function ViewSelector() {
  const open = useSelector((s) => s.open);
  const pose = useCameraPose();
  // A place that is left takes its selector with it.
  useEffect(() => () => openViewSelector(false), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      // A menu open over it closes first.
      if (e.key !== 'Escape' || (e.target as Element).closest?.('.context-menu')) return;
      // The innermost thing that is open: Escape does not also clear the selection.
      e.stopPropagation();
      openViewSelector(false);
    };
    // A click on the view beside the cube puts it away; a drag there turns the view and leaves it.
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => void (start = (e.target as Element).closest?.('.view-selector') ? null : { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) openViewSelector(false);
      start = null;
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
    };
  }, [open]);
  if (!open || !pose) return null;
  const size = Math.round(Math.max(180, Math.min(360, pose.height * 0.52)));
  // Around what the view looks at, kept inside the view.
  const keep = (v: number, room: number) => Math.max(size / 2 + 8, Math.min(room - size / 2 - 8, v));
  return (
    <div className="view-selector" style={{ left: keep(pose.center.x, pose.width) - size / 2, top: keep(pose.center.y, pose.height) - size / 2 }}>
      <ViewCube size={size} caption onChose={() => openViewSelector(false)} />
    </div>
  );
}
