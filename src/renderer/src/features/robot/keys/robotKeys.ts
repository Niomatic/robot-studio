import { isInside } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import { groupOf } from '@core/groups';
import { makeLookup } from '@core/project';
import { dispatch, redo, undo, useApp } from '@/state/store';
import { openViewSelector } from '@/features/robot/cube/ViewSelector';
import { cancelPartPlacement } from '@/features/robot/fromParts';
import { openRobotMenu } from '@/features/robot/RobotMenu';
import { chordOf, robotKey, type RobotAction } from './keymap';
import { openKeys } from './KeysSheet';
import { menuPoint, sendView, viewPointer } from './viewBus';

/** What Ctrl+C took: parts, or a sub-assembly with everything inside. Kept by this window until the next copy. */
let clip: { parts: string[] } | { assembly: string } | null = null;

/** A control that Space presses by itself. */
const pressable = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, [role="button"], [role="menuitem"], [role="tab"]');

/**
 * The keys of the 3D view (brief 144), run where they belong: in the Robot place, in Motion and — for the camera
 * alone — in control mode. Returns whether the key was one of them; the window's own keys handle the rest.
 */
export function runRobotKey(e: KeyboardEvent): boolean {
  if (e.key === 'Escape' && cancelPartPlacement()) {
    e.preventDefault();
    return true;
  }
  const s = useApp.getState();
  // Until the project has come there is nothing to act on.
  const act = s.project ? robotKey(chordOf(e), s.workspace) : null;
  if (!act) return false;
  // Tab hides only while the pointer is over the view; elsewhere it moves the keyboard focus, as everywhere.
  if ((act.do === 'hide' || act.do === 'show') && !viewPointer.over) return false;
  // Space presses the button that has the focus; Ctrl+C copies text that is selected on the page.
  if (act.do === 'orientMenu' && pressable(e.target)) return false;
  if (act.do === 'copy' && window.getSelection()?.toString()) return false;
  e.preventDefault();
  run(act);
  return true;
}

function run(act: RobotAction): void {
  const s = useApp.getState();
  const project = s.project!;
  const at = menuPoint();
  // What sits on a circuit board is the board's here (brief 189): it is not copied, deleted or picked by itself.
  const carried = boardCarriers(project);
  const own = s.selection.filter((id) => !carried.has(id));
  // A wire is laid, not copied: a second one is added between its own two places.
  const copyable = own.filter((id) => !project.parts.find((p) => p.id === id)?.route);
  switch (act.do) {
    case 'undo':
      return void undo();
    case 'redo':
      return void redo();
    case 'copy':
      if (copyable.length) {
        clip = { parts: copyable };
        return s.toast('info', `Copied ${copyable.length === 1 ? copyable[0] : `${copyable.length} parts`} — Ctrl+V puts a copy beside ${copyable.length === 1 ? 'it' : 'them'}.`);
      }
      if (s.selectedAssembly) {
        clip = { assembly: s.selectedAssembly };
        return s.toast('info', `Copied “${project.assemblies.find((a) => a.id === s.selectedAssembly)?.name}” with everything inside it.`);
      }
      if (s.selection.length) s.toast('info', 'A wire is not copied: add another one between its two places.');
      return;
    case 'paste': {
      if (clip && 'assembly' in clip) {
        const id = clip.assembly;
        if (!project.assemblies.some((a) => a.id === id)) return s.toast('info', 'The sub-assembly that was copied is gone.');
        return void dispatch<{ id: string }>({ type: 'assembly.duplicate', id }).then((r) => r && useApp.getState().selectAssembly(r.id));
      }
      const ids = clip?.parts.filter((id) => project.parts.some((p) => p.id === id)) ?? [];
      if (!clip) return s.toast('info', 'Nothing to paste: select parts and press Ctrl+C first.');
      if (!ids.length) return s.toast('info', 'The parts that were copied are gone.');
      return duplicate(ids);
    }
    case 'duplicate':
      if (copyable.length) duplicate(copyable);
      else if (s.selection.length) s.toast('info', 'A wire is not copied: add another one between its two places.');
      return;
    case 'delete':
      if (own.length) return void dispatch({ type: 'part.remove', ids: own });
      if (s.selection.length) return s.toast('info', 'It sits on a circuit board: it is taken off the board in the PCB or the schematic.');
      if (s.selectedAssembly) s.toast('info', 'A sub-assembly is dissolved or deleted with its parts from its right-click menu.');
      return;
    case 'selectAll': {
      const catalog = new Map(s.catalog.map((m) => [m.id, m]));
      const lookup = makeLookup(project, (id) => catalog.get(id));
      return s.select(
        project.parts
          .filter((p) => {
            const def = lookup(p.moduleId);
            return def && !carried.has(p.id) && p.visible !== false && isInside(project, p, s.focusAssembly) && s.groupView[groupOf(p, def)] !== 'hidden';
          })
          .map((p) => p.id),
      );
    }
    case 'save':
      return s.toast('info', 'Nothing to save: Robot Studio saves every change by itself, a moment after it is made.');
    case 'hide':
    case 'show':
    case 'normal':
      return sendView({ kind: act.do });
    case 'view':
      return sendView({ kind: 'view', view: act.view });
    case 'turn':
      return sendView({ kind: 'turn', left: act.left, up: act.up });
    case 'pan':
      return sendView({ kind: 'pan', right: act.right, up: act.up });
    case 'zoom':
      return sendView({ kind: 'zoom', factor: act.factor });
    case 'fit':
      return void window.dispatchEvent(new CustomEvent('rs:fit'));
    case 'orientMenu':
      return openRobotMenu(at.x, at.y, { orient: true });
    case 'selector':
      return openViewSelector();
    case 'shortcutBar':
      return openRobotMenu(at.x, at.y, { view: true });
    case 'menu': {
      const part = s.selection[s.selection.length - 1];
      return openRobotMenu(at.x, at.y, part ? { part } : s.selectedAssembly ? { assembly: s.selectedAssembly } : { view: true });
    }
    case 'details':
      // Details of what is selected (brief 129): asked for, never opened by a click.
      if (s.selection.length || s.selectedAssembly || s.selectedNet) s.setDetails(!s.details);
      return;
    case 'add':
      return s.setAddDialog('part');
    case 'gizmo':
      return s.setTransformMode(act.mode);
    case 'pickFaces':
      return s.togglePickMode();
    case 'keys':
      return openKeys();
  }
}

/** Copies of these parts beside them, as one step, and the copies selected. */
function duplicate(ids: string[]): void {
  void dispatch<{ id?: string; ids?: string[] }>(ids.length === 1 ? { type: 'part.duplicate', id: ids[0] } : { type: 'part.duplicate', ids }).then((r) => {
    const made = r?.ids ?? (r?.id ? [r.id] : []);
    if (made.length) useApp.getState().select(made);
  });
}
