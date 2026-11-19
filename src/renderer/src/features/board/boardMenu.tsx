import { ArrowUpRight, CircleDot, ListFilter, FlipVertical2, MoveHorizontal, Crosshair, CircleDashed, Focus, Layers2, LockKeyhole, PanelRight, PenTool, RefreshCw, Ruler, RotateCw, Scan, Scissors, Shield, SlidersHorizontal, Spline, SquareDashed, Trash2, Type, UnlockKeyhole } from 'lucide-react';
import { PCB_ALIGN_NAMES, PCB_ALIGNS, type PcbAlign } from '@core/pcbAlign';
import { submenu, type MenuItem } from '@/ui/ContextMenu';

/** Select similar: a submenu of what shares a property with the thing, each with how many it takes. */
const similarItem = (state: BoardMenuState, act: BoardMenuActions): MenuItem[] => !state.similar?.length || !act.selectSimilar ? [] : [
  submenu('Select similar', <ListFilter size={ICON} />, state.similar.map((choice, index) => ({ label: choice.label, hint: String(choice.count), disabled: !choice.count, run: () => act.selectSimilar!(index) })), 'All that share one property, selected together'),
];

/** What the menu is about: the selected component, else the selected copper, else the board itself. */
export interface BoardMenuState {
  board: string;
  part: { id: string; name: string; placed: boolean; side?: 'top' | 'bottom'; locked?: boolean } | null;
  /** Id of the selected track or via. */
  copper: string | null;
  /** Properties are showing. */
  open: boolean;
  /** The selected silkscreen or mask graphic (brief 155). */
  graphic?: { id: string; what: string; locked: boolean } | null;
  /** The region under the pointer, picked (brief 159). */
  region?: { kind: 'zone' | 'keepout'; id: string; name: string; locked: boolean; stale: boolean } | null;
  /** The board's own mounting hole under the pointer. */
  hole?: { id: string; diameter: string } | null;
  /** Nothing is under the pointer: the menu adds there. */
  empty?: boolean;
  /** Several placed components are selected, the one under the pointer among them (brief 159). */
  group?: string[];
  /** Tracks and vias selected together by a box (brief 187). */
  copperCount?: number;
  /** Select similar: the choices for the track, via or component the menu is about, with how many each takes. */
  similar?: { label: string; count: number }[];
  /** What the board can take: vias on a board of two or more layers, a pour where a net has a pin. */
  can?: { via: boolean; pour: boolean };
}

/** What the menu can do; the PCB place supplies each, acting on what is selected now. */
export interface BoardMenuActions {
  properties(): void;
  focus(): void;
  rotate(): void;
  /** The component — or the components selected — to the other side of the board (brief 168). */
  flip(): void;
  remove(): void;
  schematic(): void;
  robot(): void;
  /** The component's own position lock, switched (brief 184). */
  lockPart?(): void;
  /** Selects what the choice of Select similar takes. */
  selectSimilar?(index: number): void;
  fit(): void;
  setup(): void;
  editGraphic?(): void;
  lockGraphic?(): void;
  removeGraphic?(): void;
  /** A region's own actions (brief 159). */
  region?: { properties(): void; editOutline(): void; addCutout(): void; lock(): void; rebuild(): void; remove(): void };
  hole?: { edit(): void; remove(): void };
  /** Aligns or distributes the selected components, as one step. */
  align?(how: PcbAlign): void;
  /** What the empty board adds where the pointer was. */
  add?: { pour(): void; keepout(): void; via(): void; hole(): void; testPoint(): void; text(): void; opening(): void; dimension(): void; route(): void; measure(): void };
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
  // What the board adds where the pointer was (brief 159): on the empty board, and under a region's own items, since pours often cover the board.
  const add = act.add;
  const addItems: MenuItem[] = add ? [
      { label: 'Add copper pour here', disabled: !state.can?.pour, icon: <Layers2 size={ICON} />, run: add.pour },
      { label: 'Add keepout here', icon: <Shield size={ICON} />, run: add.keepout },
      { label: 'Add via here…', disabled: !state.can?.via, icon: <CircleDot size={ICON} />, run: add.via },
      { label: 'Add mounting hole here…', icon: <CircleDashed size={ICON} />, run: add.hole },
      { label: 'Add test point here…', disabled: !state.can?.pour, icon: <Crosshair size={ICON} />, run: add.testPoint },
      { label: 'Add text here', icon: <Type size={ICON} />, run: add.text },
      { label: 'Add mask opening here', icon: <SquareDashed size={ICON} />, run: add.opening },
      { label: 'Add dimension from here', icon: <MoveHorizontal size={ICON} />, run: add.dimension },
      { label: 'Route from here', hint: 'X', icon: <Spline size={ICON} />, run: add.route },
      { label: 'Measure from here', hint: 'M', icon: <Ruler size={ICON} />, run: add.measure },
      'separator' as const
  ] : [];
  if (state.region && act.region) {
    const region = act.region, locked = state.region.locked;
    return { title: `${state.region.kind === 'zone' ? 'Copper pour' : 'Keepout'} · ${state.region.name}`, items: [
      { label: 'Properties', hint: 'Double-click', icon: <PanelRight size={ICON} />, run: region.properties },
      { label: 'Edit outline', disabled: locked, icon: <PenTool size={ICON} />, run: region.editOutline },
      { label: 'Add cutout', disabled: locked, icon: <Scissors size={ICON} />, run: region.addCutout },
      ...(state.region.kind === 'zone' ? [{ label: state.region.stale ? 'Rebuild regions' : 'Rebuild regions again', hint: 'B', icon: <RefreshCw size={ICON} />, run: region.rebuild }] : []),
      'separator',
      { label: locked ? 'Unlock' : 'Lock', icon: locked ? <UnlockKeyhole size={ICON} /> : <LockKeyhole size={ICON} />, run: region.lock },
      { label: 'Delete', hint: 'Del', disabled: locked, icon: <Trash2 size={ICON} />, run: region.remove },
      ...(addItems.length ? ['separator' as const, ...addItems.filter((item) => item !== 'separator')] : []),
    ] };
  }
  if (state.hole && act.hole) {
    return { title: `Mounting hole ${state.hole.id} · Ø ${state.hole.diameter}`, items: [
      { label: 'Size and place…', icon: <CircleDashed size={ICON} />, run: act.hole.edit },
      'separator',
      { label: 'Delete', hint: 'Del', icon: <Trash2 size={ICON} />, run: act.hole.remove },
    ] };
  }
  if (state.group && state.group.length > 1 && act.align) {
    const align = act.align, count = state.group.length;
    return { title: `${count} components`, items: [
      ...PCB_ALIGNS.slice(0, 6).map((how): MenuItem => ({ label: PCB_ALIGN_NAMES[how], icon: <AlignIcon how={how} />, run: () => align(how) })),
      'separator',
      ...PCB_ALIGNS.slice(6).map((how): MenuItem => ({ label: PCB_ALIGN_NAMES[how], disabled: count < 3, icon: <AlignIcon how={how} />, run: () => align(how) })),
      'separator',
      { label: 'Flip to the other side', hint: 'L', icon: <FlipVertical2 size={ICON} />, run: act.flip },
    ] };
  }
  if (state.copperCount && !state.part && !state.group?.length) {
    return { title: `${state.copperCount} tracks and vias`, items: [
      { label: `Delete the ${state.copperCount} tracks and vias`, hint: 'Del', icon: <Trash2 size={ICON} />, run: act.remove },
    ] };
  }
  if (state.part) {
    return { title: `${state.part.id} · ${state.part.name}`, items: [
      properties,
      { label: 'Focus', disabled: !state.part.placed, icon: <Focus size={ICON} />, run: act.focus },
      ...similarItem(state, act),
      { label: 'Rotate 90°', hint: 'R', disabled: !state.part.placed, icon: <RotateCw size={ICON} />, run: act.rotate },
      { label: state.part.side === 'bottom' ? 'Flip to the top side' : 'Flip to the bottom side', hint: 'L', disabled: !state.part.placed, icon: <FlipVertical2 size={ICON} />, run: act.flip },
      ...(act.lockPart ? [{ label: state.part.locked ? 'Position locked' : 'Lock position', detail: state.part.locked ? 'Clicks and drags do not move it' : 'It can be dragged, turned or taken off', toggle: !!state.part.locked, disabled: !state.part.placed, icon: state.part.locked ? <LockKeyhole size={ICON} /> : <UnlockKeyhole size={ICON} />, run: act.lockPart }] : []),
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
      ...similarItem(state, act),
      'separator',
      { label: 'Remove', hint: 'Del', icon: <Trash2 size={ICON} />, run: act.remove },
    ] };
  }
  return { title: state.board, items: [
    ...(state.empty ? addItems : []),
    properties,
    { label: 'Board setup…', icon: <SlidersHorizontal size={ICON} />, run: act.setup },
    'separator',
    { label: 'Fit the board', hint: 'F', icon: <Scan size={ICON} />, run: act.fit },
  ] };
}

/** A small picture of each alignment: boxes against the line they meet, or spaced along one. */
function AlignIcon({ how }: { how: PcbAlign }) {
  const rects: Record<PcbAlign, [number, number, number, number][]> = {
    left: [[2, 3, 7, 3], [2, 8, 10, 3]], right: [[5, 3, 7, 3], [2, 8, 10, 3]], top: [[3, 2, 3, 7], [8, 2, 3, 10]], bottom: [[3, 5, 3, 7], [8, 2, 3, 10]],
    centerX: [[4, 3, 6, 3], [2, 8, 10, 3]], centerY: [[3, 4, 3, 6], [8, 2, 3, 10]], distributeX: [[1, 4, 2, 6], [6, 4, 2, 6], [11, 4, 2, 6]], distributeY: [[4, 1, 6, 2], [4, 6, 6, 2], [4, 11, 6, 2]],
  };
  const line = { left: 'M1.5 1v12', right: 'M12.5 1v12', top: 'M1 1.5h12', bottom: 'M1 12.5h12', centerX: 'M7 1v12', centerY: 'M1 7h12', distributeX: '', distributeY: '' }[how];
  return <svg width={ICON} height={ICON} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={1.1}>{line && <path d={line} />}{rects[how].map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={.6} />)}</svg>;
}
