import { useCallback, useEffect } from 'react';
import { create } from 'zustand';
import { client } from '@/state/api';
import { dispatch, useApp, useLookup } from '@/state/store';
import { ContextMenu } from '@/ui/ContextMenu';
import { openViewSelector } from './cube/ViewSelector';
import { openKeys } from './keys/KeysSheet';
import { sendView } from './keys/viewBus';
import { robotMenu, type RobotMenuActions, type RobotMenuTarget } from './menuItems';

/** The menu that is open: where, and on what. One for the place — the 3D view and the outline both open it. */
const useMenu = create<{ at: { x: number; y: number; target: RobotMenuTarget } | null }>(() => ({ at: null }));
// Nothing is opened while no place is there to draw it (control mode has the outline but not this menu).
let mounted = 0;
// Where the last menu opened: "View orientation" opens there, in place of the menu it was chosen from.
let last = { x: 0, y: 0 };

/** Opens the right-click menu of the Robot place at a point of the window. What was right-clicked is selected first, as a click would. */
export function openRobotMenu(x: number, y: number, target: RobotMenuTarget): void {
  if (!mounted) return;
  const s = useApp.getState();
  if ('part' in target && !s.selection.includes(target.part)) s.select([target.part]);
  if ('assembly' in target) s.selectAssembly(target.assembly);
  last = { x, y };
  useMenu.setState({ at: { x, y, target } });
}

/** What the place's menus do — also the bar's orientation menu (ViewModes). */
export const robotMenuActions: RobotMenuActions = {
  details: (tab) => useApp.getState().setDetails(true, tab),
  openAssembly: (id) => useApp.getState().setFocusAssembly(id),
  setVisible: (id, visible) => void dispatch({ type: 'part.update', id, patch: { visible } }),
  duplicatePart: (id) => void dispatch({ type: 'part.duplicate', id }),
  removeParts: (ids) => void dispatch({ type: 'part.remove', ids }),
  duplicateAssembly: (id) => void dispatch<{ id: string }>({ type: 'assembly.duplicate', id }).then((r) => r && useApp.getState().selectAssembly(r.id)),
  removeAssembly: (id, deleteParts) => void dispatch({ type: 'assembly.remove', id, deleteParts }),
  edit: (view) => useApp.getState().openWindow(view),
  editPcb: (boardId) => useApp.getState().openPcb(boardId),
  openSchematic: (boardId) => useApp.getState().openSchematic(boardId),
  // Its own appearance is replaced whole by the command: the rest of it (picture, title, colour) is kept.
  setHardware: (partId, kind) => {
    const part = useApp.getState().project?.parts.find((p) => p.id === partId);
    if (!part) return;
    const { icon: _old, ...rest } = part.schematicAppearance ?? {};
    const appearance = kind ? { ...rest, icon: kind } : rest;
    void dispatch({ type: 'schematic.appearance.set', target: { kind: 'part', id: partId }, appearance: Object.keys(appearance).length ? appearance : null });
  },
  // In the main window the views show the whole robot again; from a window of its own the main window is asked for, in Robot.
  showRobot: () => (client.view ? useApp.getState().setWorkspace('assembly') : useApp.getState().setFocusAssembly(null)),
  add: () => useApp.getState().setAddDialog('part'),
  fit: () => window.dispatchEvent(new CustomEvent('rs:fit')),
  pickFaces: () => useApp.getState().togglePickMode(),
  orient: (view) => sendView(view === 'normal' ? { kind: 'normal' } : { kind: 'view', view }),
  orientMenu: () => openRobotMenu(last.x, last.y, { orient: true }),
  selector: () => openViewSelector(true),
  keys: () => openKeys(),
};

/** The right-click menu of the Robot place (briefs 123, 129), drawn once by the 3D view. */
export function RobotMenu() {
  const at = useMenu((s) => s.at);
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const focus = useApp((s) => s.focusAssembly);
  const pickMode = useApp((s) => s.pickMode);
  const facePicked = useApp((s) => s.pickedFace !== null);
  const workspace = useApp((s) => s.workspace);
  const lookup = useLookup();
  const close = useCallback(() => useMenu.setState({ at: null }), []);
  useEffect(() => {
    mounted++;
    return () => {
      mounted--;
      close();
    };
  }, [close]);
  if (!at) return null;
  const menu = robotMenu(project, lookup, at.target, { selection, focus, pickMode, facePicked, canAdd: workspace === 'assembly', editing: client.view }, robotMenuActions);
  return menu && <ContextMenu x={at.x} y={at.y} title={menu.title} items={menu.items} close={close} />;
}
