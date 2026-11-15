import { Cable, Copy, Eye, EyeOff, Factory, Keyboard, LogIn, LogOut, MousePointerClick, PanelRight, Plus, Scan, ScrollText, ScanFace, Trash2, Ungroup } from 'lucide-react';
import type { ModuleLookup, Project } from '@core/types';
import type { DetailsTab } from '@/state/store';
import type { MenuItem } from '@/ui/ContextMenu';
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
  add(): void;
  fit(): void;
  pickFaces(): void;
  /** One of SolidWorks' standard views, or Normal To. */
  orient(view: StandardView | 'normal'): void;
  orientMenu(): void;
  keys(): void;
}

const ICON = 14;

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
    return { title: `${part.name} · ${part.id}`, items: [
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details('overview') },
      def.manufacturing
        ? { label: 'Material & making', icon: <Factory size={ICON} />, run: () => act.details('making') }
        : { label: 'Specifications', icon: <ScrollText size={ICON} />, run: () => act.details('specs') },
      ...(def.pins?.length ? [{ label: 'Wiring', icon: <Cable size={ICON} />, run: () => act.details('wiring') }] : []),
      'separator',
      ...(home && state.focus !== home.id ? [{ label: `Open “${home.name}”`, icon: <LogIn size={ICON} />, run: () => act.openAssembly(home.id) }] : []),
      ...(state.focus ? [{ label: 'Back to the whole robot', icon: <LogOut size={ICON} />, run: () => act.openAssembly(null) }] : []),
      { label: hidden ? 'Show' : 'Hide', icon: hidden ? <Eye size={ICON} /> : <EyeOff size={ICON} />, run: () => act.setVisible(part.id, hidden) },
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
  if ('orient' in target) {
    // SolidWorks' View Orientation (Space): the standard views with their keys, Ctrl+1 … Ctrl+8.
    return { title: 'View orientation', items: [
      ...STANDARD_VIEWS.map((v): MenuItem => ({ label: v.label, hint: `Ctrl+${v.key}`, icon: <OrientIcon view={v.id} />, run: () => act.orient(v.id) })),
      { label: 'Normal to', hint: 'Ctrl+8', icon: <ScanFace size={ICON} />, detail: state.facePicked ? 'Straight at the face that is picked' : 'No face is picked: the nearest of the six square views', run: () => act.orient('normal') },
      'separator',
      { label: 'Fit the view', hint: 'F', icon: <Scan size={ICON} />, run: act.fit },
    ] };
  }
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
