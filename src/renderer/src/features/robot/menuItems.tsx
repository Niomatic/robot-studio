import { Bot, Box, Cable, CircuitBoard, Copy, Eye, EyeOff, Factory, Folder, Keyboard, LogIn, LogOut, MousePointerClick, PanelRight, Plus, Rotate3d, Scan, ScrollText, ScanFace, Trash2, Ungroup, Workflow } from 'lucide-react';
import { hierarchyOf, type HierarchyLevel } from '@core/assembly';
import { SCHEMATIC_AVATAR_ICONS, defaultSchematicIcon, partKind, type SchematicAvatarIcon } from '@core/schematicAppearance';
import type { ModuleLookup, Project } from '@core/types';
import type { WindowView } from '@core/windows';
import type { DetailsTab } from '@/state/store';
import { submenu, type MenuItem } from '@/ui/ContextMenu';
import { PART_KIND_LABEL, PartKindIcon } from '@/ui/PartKindIcon';
import { OrientIcon } from './keys/OrientIcon';
import { STANDARD_VIEWS, type StandardView } from './keys/orient';

/** What was right-clicked in the Robot place: a part (or wire), a sub-assembly of the outline, or the view itself — or the view's orientations (Space). */
export type RobotMenuTarget = { part: string } | { assembly: string } | { view: true } | { orient: true };

/** What the window is showing, as far as the menu cares. */
export interface RobotMenuState {
  selection: string[];
  /** The sub-assembly the views are opened on. */
  focus: string | null;
  pickMode: boolean;
  /** Adding is the Robot place's: Motion shows the same robot but does not build it. */
  canAdd: boolean;
  /** A face is picked with Pick faces: Normal To looks straight at it. */
  facePicked?: boolean;
  /** What this window edits by itself, when it is the window of one sub-assembly or part: that level is not offered again. */
  editing?: WindowView | null;
}

/** What the menu can do; the place supplies each. */
export interface RobotMenuActions {
  details(tab?: DetailsTab): void;
  openAssembly(id: string | null): void;
  setVisible(id: string, visible: boolean): void;
  duplicatePart(id: string): void;
  removeParts(ids: string[]): void;
  duplicateAssembly(id: string): void;
  removeAssembly(id: string, deleteParts: boolean): void;
  /** Opens a sub-assembly or a part in a window of its own, to be edited by itself (brief 175). */
  edit(view: WindowView): void;
  /** A circuit board is edited where it is designed: the PCB place, on that board. */
  editPcb(boardId: string): void;
  /** Its schematic: the Schematic place, on that board (brief 189). */
  openSchematic(boardId: string): void;
  /** The kind of hardware an electrical part is shown as (brief 193); null: what its module says. */
  setHardware(partId: string, kind: SchematicAvatarIcon | null): void;
  /** Shows the whole robot, in the main window. */
  showRobot(): void;
  add(): void;
  fit(): void;
  pickFaces(): void;
  /** One of SolidWorks' standard views, or Normal To. */
  orient(view: StandardView | 'normal'): void;
  orientMenu(): void;
  /** SolidWorks' View Selector: the view cube large around the model (brief 186). */
  selector(): void;
  keys(): void;
}

const ICON = 14;

/** The window that edits a level of the hierarchy by itself; none for the robot (that is the main window) and for a wire (it has no shape of its own). */
export const editorOf = (level: HierarchyLevel): WindowView | null => (level.kind === 'assembly' ? { assembly: level.id } : level.kind === 'part' && !level.wire && !level.board ? { part: level.id } : null);
/** The board a level is, when it is a circuit board: it is edited in the PCB place, not in a window of the solid design (brief 181). */
export const pcbOf = (level: HierarchyLevel): string | undefined => (level.kind === 'part' ? level.board : undefined);

/**
 * The hierarchy a thing sits in, as the first rows of its menu (brief 175): the robot, every sub-assembly it is
 * inside, and itself — close together, set in level by level. A click on a level opens that level to be edited
 * in a window of its own; the robot's row shows the whole robot.
 */
function hierarchyRows(project: Project, target: { part: string } | { assembly: string }, state: RobotMenuState, act: RobotMenuActions): MenuItem[] {
  const levels = hierarchyOf(project, target);
  const here = state.editing ? JSON.stringify(state.editing) : '';
  const rows = levels.map((level, depth): MenuItem => {
    if (level.kind === 'robot') return { label: level.name, indent: 0, icon: <Bot size={ICON} />, hint: 'Whole robot', run: act.showRobot };
    const view = editorOf(level), board = pcbOf(level);
    const open = !!view && JSON.stringify(view) === here;
    return {
      label: level.kind === 'part' ? `${level.name} · ${level.id}` : level.name,
      indent: depth,
      on: depth === levels.length - 1,
      icon: board ? <CircuitBoard size={ICON} /> : level.kind === 'part' ? <Box size={ICON} /> : <Folder size={ICON} />,
      hint: board ? 'Edit in PCB' : view ? (open ? 'Open here' : 'Edit ↗') : undefined,
      disabled: !board && (!view || open),
      run: () => (board ? act.editPcb(board) : view && act.edit(view)),
    };
  });
  return rows.length > 1 ? [...rows, 'separator'] : [];
}

/**
 * SolidWorks' View Orientation (Space, and the bar's orientation menu): the standard views with their keys, Ctrl+1 … Ctrl+8,
 * Normal To, and the View Selector — the view cube large around the model (brief 190).
 */
export function orientItems(facePicked: boolean, act: Pick<RobotMenuActions, 'orient' | 'selector' | 'fit'>): MenuItem[] {
  return [
    ...STANDARD_VIEWS.map((v): MenuItem => ({ label: v.label, hint: `Ctrl+${v.key}`, icon: <OrientIcon view={v.id} />, run: () => act.orient(v.id) })),
    { label: 'Normal to', hint: 'Ctrl+8', icon: <ScanFace size={ICON} />, detail: facePicked ? 'Straight at the face that is picked' : 'No face is picked: the nearest of the six square views', run: () => act.orient('normal') },
    'separator',
    { label: 'View selector', hint: 'Ctrl+Space', icon: <Rotate3d size={ICON} />, detail: 'The cube around the robot — or hold Ctrl over the view', run: act.selector },
    { label: 'Fit the view', hint: 'F', icon: <Scan size={ICON} />, run: act.fit },
  ];
}

/**
 * The right-click menu of the Robot place (briefs 123, 129), for what is under the pointer. It is where a
 * thing's details are asked for, and where what need not be at hand in the dock lives.
 */
export function robotMenu(project: Project, lookup: ModuleLookup, target: RobotMenuTarget, state: RobotMenuState, act: RobotMenuActions): { title: string; items: MenuItem[] } | null {
  if ('part' in target) {
    const part = project.parts.find((p) => p.id === target.part);
    const def = part && lookup(part.moduleId);
    if (!part || !def) return null;
    // Right-clicking one of several selected parts is about all of them.
    if (state.selection.length > 1 && state.selection.includes(part.id)) {
      const ids = state.selection;
      return { title: `${ids.length} parts`, items: [
        { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details('overview') },
        'separator',
        { label: `Delete ${ids.length} parts`, hint: 'Del', icon: <Trash2 size={ICON} />, run: () => act.removeParts(ids) },
      ] };
    }
    const home = part.assemblyId ? project.assemblies.find((a) => a.id === part.assemblyId) : undefined;
    const hidden = part.visible === false;
    const places = [
      ...(home && state.focus !== home.id ? [{ label: `Open “${home.name}”`, icon: <LogIn size={ICON} />, run: () => act.openAssembly(home.id) }] : []),
      ...(state.focus ? [{ label: 'Back to the whole robot', icon: <LogOut size={ICON} />, run: () => act.openAssembly(null) }] : []),
      { label: hidden ? 'Show' : 'Hide', icon: hidden ? <Eye size={ICON} /> : <EyeOff size={ICON} />, run: () => act.setVisible(part.id, hidden) },
    ];
    // A circuit board is one component with what it carries (brief 189): it is opened where it is designed, never copied,
    // and taken out of the robot whole — its PCB and its schematic stay.
    const board = def.board?.id;
    if (board) return { title: `${part.name} · ${part.id}`, items: [
      ...hierarchyRows(project, { part: part.id }, state, act),
      { label: 'Open in PCB', hint: 'double-click', icon: <CircuitBoard size={ICON} />, run: () => act.editPcb(board) },
      { label: 'Open its schematic', icon: <Workflow size={ICON} />, run: () => act.openSchematic(board) },
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details('overview') },
      'separator',
      ...places,
      'separator',
      { label: 'Take out of the robot', hint: 'Del', detail: 'Its PCB and schematic stay; Add → Circuit board puts it back', icon: <Trash2 size={ICON} />, run: () => act.removeParts([part.id]) },
    ] };
    // An electrical part's kind: the icon it has in the outline and on the schematic (brief 193).
    const kind = partKind(project, lookup, part), own = part.schematicAppearance?.icon;
    const hardware = kind ? [submenu('Icon', <PartKindIcon kind={kind} size={ICON} />, [
      { label: `As its module says: ${PART_KIND_LABEL[defaultSchematicIcon(def)]}`, on: !own, icon: <PartKindIcon kind={defaultSchematicIcon(def)} size={ICON} />, run: () => act.setHardware(part.id, null) },
      'separator',
      ...SCHEMATIC_AVATAR_ICONS.map((icon): MenuItem => ({ label: PART_KIND_LABEL[icon], on: own === icon, icon: <PartKindIcon kind={icon} size={ICON} />, run: () => act.setHardware(part.id, icon) })),
    ], PART_KIND_LABEL[kind])] : [];
    return { title: `${part.name} · ${part.id}`, items: [
      ...hierarchyRows(project, { part: part.id }, state, act),
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details('overview') },
      def.manufacturing
        ? { label: 'Build', detail: 'How it is made, its files — and making it', icon: <Factory size={ICON} />, run: () => act.details('making') }
        : { label: 'Specifications', icon: <ScrollText size={ICON} />, run: () => act.details('specs') },
      ...(def.pins?.length ? [{ label: 'Wiring', icon: <Cable size={ICON} />, run: () => act.details('wiring') }] : []),
      'separator',
      ...places,
      ...hardware,
      // A wire is laid, not copied: a second one is added between its own two places.
      ...(part.route ? [] : [{ label: 'Duplicate', hint: 'Ctrl+D', icon: <Copy size={ICON} />, run: () => act.duplicatePart(part.id) }]),
      'separator',
      { label: 'Delete', hint: 'Del', icon: <Trash2 size={ICON} />, run: () => act.removeParts([part.id]) },
    ] };
  }
  if ('assembly' in target) {
    const assembly = project.assemblies.find((a) => a.id === target.assembly);
    if (!assembly) return null;
    const opened = state.focus === assembly.id;
    const empty = !project.parts.some((p) => p.assemblyId === assembly.id) && !project.assemblies.some((a) => a.parentId === assembly.id);
    return { title: `${assembly.name} · ${assembly.id}`, items: [
      ...hierarchyRows(project, { assembly: assembly.id }, state, act),
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details('overview') },
      opened
        ? { label: 'Back to the whole robot', icon: <LogOut size={ICON} />, run: () => act.openAssembly(null) }
        : { label: 'Open', hint: 'double-click', icon: <LogIn size={ICON} />, run: () => act.openAssembly(assembly.id) },
      { label: 'Duplicate with everything inside', icon: <Copy size={ICON} />, run: () => act.duplicateAssembly(assembly.id) },
      'separator',
      { label: 'Dissolve', hint: 'keeps its parts', icon: <Ungroup size={ICON} />, run: () => act.removeAssembly(assembly.id, false) },
      { label: 'Delete with its parts', disabled: empty, icon: <Trash2 size={ICON} />, run: () => act.removeAssembly(assembly.id, true) },
    ] };
  }
  if ('orient' in target) return { title: 'View orientation', items: orientItems(!!state.facePicked, act) };
  return { title: 'This view', items: [
    ...(state.canAdd ? [{ label: 'Add…', hint: 'A', icon: <Plus size={ICON} />, run: act.add }, 'separator' as const] : []),
    { label: 'Fit the view', hint: 'F', icon: <Scan size={ICON} />, run: act.fit },
    { label: 'View orientation', hint: 'Space', icon: <OrientIcon view="isometric" />, run: act.orientMenu },
    ...(state.canAdd ? [{ label: state.pickMode ? 'Stop picking faces' : 'Pick faces', hint: 'P', icon: <MousePointerClick size={ICON} />, run: act.pickFaces }] : []),
    ...(state.focus ? ['separator' as const, { label: 'Back to the whole robot', icon: <LogOut size={ICON} />, run: () => act.openAssembly(null) }] : []),
    'separator',
    { label: 'Keyboard shortcuts', hint: '?', icon: <Keyboard size={ICON} />, run: act.keys },
  ] };
}
