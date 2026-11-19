import { useEffect } from 'react';
import { create } from 'zustand';
import { useApp } from '@/state/store';
import { onView, useCameraPose } from './cameraPose';
import { ViewCube } from './ViewCube';

/** `open`: shown until a view is chosen (Ctrl+Space, the menus). `held`: shown while Ctrl is held over the view. */
const useSelector = create<{ open: boolean; held: boolean }>(() => ({ open: false, held: false }));

/** Shows or puts away SolidWorks' View Selector until a view is chosen (Ctrl+Space): with no argument it switches. */
export const openViewSelector = (open?: boolean): void => useSelector.setState((s) => ({ open: open ?? !s.open }));

/**
 * How long Ctrl is held alone before the cube comes (brief 195): under what the eye takes for a wait, and long enough
 * that a Ctrl+Z, Ctrl+C or Ctrl+click typed at once does not flash it.
 */
const HOLD_MS = 90;

/** Where Ctrl is not the view's: typing, or a dialog or menu in front. */
const elsewhere = (target: EventTarget | null) =>
  (target instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable || !!target.closest('.monaco-editor'))) ||
  !!document.querySelector('.context-menu-layer, [role="dialog"]');

/**
 * SolidWorks' View Selector (briefs 190, 192): the view cube drawn large around what the view looks at, in its
 * perspective. It is there while Ctrl is held over the 3D view with nothing selected — a click on a face, an edge
 * or a corner looks from there, and the cube turns with the view until Ctrl is let go — or, from Ctrl+Space and
 * the menus, until a view is chosen. Dragging it turns the view. Escape or a click beside it put it away.
 */
export function ViewSelector() {
  const { open, held } = useSelector();
  const pose = useCameraPose();
  // With something selected Ctrl is the selection's (Ctrl+click adds to it): the cube does not stand in its way.
  const busy = useApp((s) => s.selection.length > 0 || s.selectedAssembly !== null);

  // Ctrl held alone over the view brings the cube; any other key, a press or the wheel before it comes is a Ctrl+ something.
  useEffect(() => {
    let timer = 0;
    // Where the pointer is, over anything: what is under it is asked when Ctrl is pressed — the cube itself takes the
    // pointer off the canvas, so the view's own "pointer over" would say no after the cube was used.
    const pointer = { x: 0, y: 0, known: false };
    const moved = (e: PointerEvent) => Object.assign(pointer, { x: e.clientX, y: e.clientY, known: true });
    const cancel = () => {
      window.clearTimeout(timer);
      timer = 0;
    };
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Control') {
        cancel();
        if (useSelector.getState().held) useSelector.setState({ held: false });
        return;
      }
      if (e.repeat || timer || e.shiftKey || e.altKey || e.metaKey || !pointer.known || !onView(pointer.x, pointer.y) || elsewhere(e.target)) return;
      const s = useApp.getState();
      if (s.selection.length || s.selectedAssembly) return;
      timer = window.setTimeout(() => {
        timer = 0;
        useSelector.setState({ held: true });
      }, HOLD_MS);
    };
    const letGo = () => {
      cancel();
      if (useSelector.getState().held) useSelector.setState({ held: false });
    };
    const up = (e: KeyboardEvent) => void (e.key === 'Control' && letGo());
    window.addEventListener('pointermove', moved, true);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('wheel', cancel, true);
    window.addEventListener('blur', letGo);
    return () => {
      letGo();
      window.removeEventListener('pointermove', moved, true);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('pointerdown', cancel, true);
      window.removeEventListener('wheel', cancel, true);
      window.removeEventListener('blur', letGo);
    };
  }, []);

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

  if (!(open || (held && !busy)) || !pose) return null;
  const size = Math.round(Math.max(180, Math.min(360, pose.height * 0.52)));
  // Around what the view looks at, kept inside the view.
  const keep = (v: number, room: number) => Math.max(size / 2 + 8, Math.min(room - size / 2 - 8, v));
  return (
    <div className="view-selector" style={{ left: keep(pose.center.x, pose.width) - size / 2, top: keep(pose.center.y, pose.height) - size / 2 }}>
      {/* While Ctrl is held the cube stays after a click, so one view after another can be tried; Ctrl let go puts it away. */}
      <ViewCube size={size} hint={open ? 'Click a face, an edge or a corner · drag to turn' : 'Click a face, an edge or a corner'} onChose={() => openViewSelector(false)} />
    </div>
  );
}
