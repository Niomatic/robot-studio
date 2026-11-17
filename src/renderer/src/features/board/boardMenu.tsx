import { ArrowUpRight, Focus, LockKeyhole, PanelRight, PenTool, RotateCw, Scan, SlidersHorizontal, Trash2, UnlockKeyhole } from 'lucide-react';
import type { MenuItem } from '@/ui/ContextMenu';

/** What the menu is about: the selected component, else the selected copper, else the board itself. */
export interface BoardMenuState {
  board: string;
  part: { id: string; name: string; placed: boolean } | null;
  /** Id of the selected track or via. */
  copper: string | null;
  /** Properties are showing. */
  open: boolean;
  /** The selected silkscreen or mask graphic (brief 155). */
  graphic?: { id: string; what: string; locked: boolean } | null;
}

/** What the menu can do; the PCB place supplies each, acting on what is selected now. */
export interface BoardMenuActions {
  properties(): void;
  focus(): void;
  rotate(): void;
  remove(): void;
  schematic(): void;
  robot(): void;
  fit(): void;
  setup(): void;
  editGraphic?(): void;
  lockGraphic?(): void;
  removeGraphic?(): void;
}

const ICON = 14;

/**
 * The right-click menu of the PCB canvas (briefs 123, 129). It is where Properties are asked for — a click on
 * the canvas opens nothing — and it holds what the canvas tools do for the selection, with the ways out to the
 * same part in the schematic and on the robot.
 */
export function boardMenu(state: BoardMenuState, act: BoardMenuActions): { title: string; items: MenuItem[] } {
  const properties: MenuItem = { label: state.open ? 'Hide properties' : 'Properties', icon: <PanelRight size={ICON} />, run: act.properties };
  if (state.graphic) {
    return { title: `${state.graphic.what} · ${state.graphic.id}`, items: [
      { label: 'Edit in Silkscreen & mask', icon: <PenTool size={ICON} />, run: () => act.editGraphic?.() },
      { label: state.graphic.locked ? 'Unlock' : 'Lock', icon: state.graphic.locked ? <UnlockKeyhole size={ICON} /> : <LockKeyhole size={ICON} />, run: () => act.lockGraphic?.() },
      'separator',
      { label: 'Delete', hint: 'Del', disabled: state.graphic.locked, icon: <Trash2 size={ICON} />, run: () => act.removeGraphic?.() },
    ] };
  }
  if (state.part) {
    return { title: `${state.part.id} · ${state.part.name}`, items: [
      properties,
      { label: 'Focus', disabled: !state.part.placed, icon: <Focus size={ICON} />, run: act.focus },
      { label: 'Rotate 90°', hint: 'R', disabled: !state.part.placed, icon: <RotateCw size={ICON} />, run: act.rotate },
      'separator',
      { label: 'Show on the schematic', icon: <ArrowUpRight size={ICON} />, run: act.schematic },
      { label: 'Show on the robot', icon: <ArrowUpRight size={ICON} />, run: act.robot },
      'separator',
      { label: 'Take off the board', hint: 'Del', disabled: !state.part.placed, icon: <Trash2 size={ICON} />, run: act.remove },
    ] };
  }
  if (state.copper) {
    return { title: `Copper · ${state.copper}`, items: [
      properties,
      { label: 'Focus', icon: <Focus size={ICON} />, run: act.focus },
      'separator',
      { label: 'Remove', hint: 'Del', icon: <Trash2 size={ICON} />, run: act.remove },
    ] };
  }
  return { title: state.board, items: [
    properties,
    { label: 'Board setup…', icon: <SlidersHorizontal size={ICON} />, run: act.setup },
    'separator',
    { label: 'Fit the board', hint: 'F', icon: <Scan size={ICON} />, run: act.fit },
  ] };
}
