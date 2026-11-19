import type { Workspace } from '@core/types';
import { PAN_STEP, STANDARD_VIEWS, ZOOM_STEP, type StandardView } from './orient';

/**
 * The keys of the 3D view (brief 144): SolidWorks' defaults where SolidWorks has one, the studio's own keys
 * beside them. One table: the window acts by it and the list of keys (?) is drawn from it, so the two agree.
 */

export type RobotAction =
  | { do: 'undo' }
  | { do: 'redo' }
  | { do: 'copy' }
  | { do: 'paste' }
  | { do: 'duplicate' }
  | { do: 'delete' }
  | { do: 'selectAll' }
  | { do: 'save' }
  | { do: 'hide' }
  | { do: 'show' }
  | { do: 'view'; view: StandardView }
  | { do: 'normal' }
  | { do: 'orientMenu' }
  | { do: 'selector' }
  | { do: 'fit' }
  | { do: 'zoom'; factor: number }
  | { do: 'turn'; left: number; up: number }
  | { do: 'pan'; right: number; up: number }
  | { do: 'shortcutBar' }
  | { do: 'menu' }
  | { do: 'details' }
  | { do: 'add' }
  | { do: 'gizmo'; mode: 'translate' | 'rotate' }
  | { do: 'pickFaces' }
  | { do: 'keys' };

/**
 * Where a key works: `view` only moves the camera (also in control mode, which drives the robot), `look` acts
 * on what is selected or opens a menu (Robot and Motion), `build` changes the robot (the Robot place alone).
 * `window` keys are listed here and handled elsewhere: in app/shortcuts.ts, or — Ctrl held — by the view's ViewSelector.
 */
export type KeyScope = 'view' | 'look' | 'build' | 'window';
export type KeyGroup = 'View' | 'Edit' | 'Show and hide' | 'Tools';

export interface KeyRow {
  label: string;
  group: KeyGroup;
  scope: KeyScope;
  /** A SolidWorks default: SOLIDWORKS Help 2024 lists it, or it is the Windows key SolidWorks' menus carry. */
  sw?: true;
  /** Each key that does it, as a chord (`ctrl+shift+z`), with what it does. */
  keys: [string, RobotAction | null][];
}

const STEP = 15;
const arrows = (mod: string, act: (dx: number, dy: number) => RobotAction): [string, RobotAction][] => [
  [`${mod}arrowleft`, act(-1, 0)],
  [`${mod}arrowright`, act(1, 0)],
  [`${mod}arrowup`, act(0, 1)],
  [`${mod}arrowdown`, act(0, -1)],
];

export const ROBOT_KEYS: KeyRow[] = [
  { label: 'View orientation', group: 'View', scope: 'look', sw: true, keys: [['space', { do: 'orientMenu' }]] },
  // The view cube around the model (briefs 190, 192): while Ctrl is held over the view — the view's own, ViewSelector — or until a view is chosen.
  { label: 'View selector, while held over the view', group: 'View', scope: 'window', keys: [['ctrl', null]] },
  { label: 'View selector, until a view is chosen', group: 'View', scope: 'view', sw: true, keys: [['ctrl+space', { do: 'selector' }]] },
  ...STANDARD_VIEWS.map((v): KeyRow => ({ label: v.label, group: 'View', scope: 'view', sw: true, keys: [[`ctrl+${v.key}`, { do: 'view', view: v.id }]] })),
  { label: 'Normal to the picked face', group: 'View', scope: 'view', sw: true, keys: [['ctrl+8', { do: 'normal' }]] },
  { label: 'Zoom to fit', group: 'View', scope: 'view', sw: true, keys: [['f', { do: 'fit' }]] },
  { label: 'Zoom in', group: 'View', scope: 'view', sw: true, keys: [['shift+z', { do: 'zoom', factor: 1 / ZOOM_STEP }]] },
  { label: 'Zoom out', group: 'View', scope: 'view', sw: true, keys: [['z', { do: 'zoom', factor: ZOOM_STEP }]] },
  { label: `Turn the model ${STEP}°`, group: 'View', scope: 'view', sw: true, keys: arrows('', (x, y) => ({ do: 'turn', left: (0 - x) * STEP, up: y * STEP })) },
  { label: 'Turn the model 90°', group: 'View', scope: 'view', sw: true, keys: arrows('shift+', (x, y) => ({ do: 'turn', left: (0 - x) * 90, up: y * 90 })) },
  { label: 'Move the model', group: 'View', scope: 'view', sw: true, keys: arrows('ctrl+', (x, y) => ({ do: 'pan', right: x * PAN_STEP, up: y * PAN_STEP })) },

  { label: 'Undo', group: 'Edit', scope: 'view', sw: true, keys: [['ctrl+z', { do: 'undo' }]] },
  { label: 'Redo', group: 'Edit', scope: 'view', sw: true, keys: [['ctrl+y', { do: 'redo' }], ['ctrl+shift+z', { do: 'redo' }]] },
  { label: 'Copy the selected parts', group: 'Edit', scope: 'look', sw: true, keys: [['ctrl+c', { do: 'copy' }]] },
  { label: 'Paste them beside the originals', group: 'Edit', scope: 'look', sw: true, keys: [['ctrl+v', { do: 'paste' }]] },
  { label: 'Duplicate the selected parts', group: 'Edit', scope: 'look', keys: [['ctrl+d', { do: 'duplicate' }]] },
  { label: 'Delete the selected parts', group: 'Edit', scope: 'look', sw: true, keys: [['delete', { do: 'delete' }], ['backspace', { do: 'delete' }]] },
  { label: 'Select every part shown', group: 'Edit', scope: 'look', keys: [['ctrl+a', { do: 'selectAll' }]] },
  { label: 'Save — every change is saved already', group: 'Edit', scope: 'look', sw: true, keys: [['ctrl+s', { do: 'save' }]] },

  { label: 'Hide the part under the pointer', group: 'Show and hide', scope: 'look', sw: true, keys: [['tab', { do: 'hide' }]] },
  { label: 'Show the hidden parts under the pointer', group: 'Show and hide', scope: 'look', sw: true, keys: [['shift+tab', { do: 'show' }]] },

  { label: 'Shortcut bar: the tools, at the pointer', group: 'Tools', scope: 'look', sw: true, keys: [['s', { do: 'shortcutBar' }]] },
  { label: 'Menu of what is selected', group: 'Tools', scope: 'look', sw: true, keys: [['shift+f10', { do: 'menu' }], ['contextmenu', { do: 'menu' }]] },
  { label: 'Details of what is selected', group: 'Tools', scope: 'look', keys: [['d', { do: 'details' }]] },
  { label: 'Add a part', group: 'Tools', scope: 'build', keys: [['a', { do: 'add' }]] },
  { label: 'Move with the gizmo', group: 'Tools', scope: 'build', keys: [['w', { do: 'gizmo', mode: 'translate' }], ['g', { do: 'gizmo', mode: 'translate' }]] },
  { label: 'Rotate with the gizmo', group: 'Tools', scope: 'build', keys: [['e', { do: 'gizmo', mode: 'rotate' }], ['r', { do: 'gizmo', mode: 'rotate' }]] },
  { label: 'Pick faces', group: 'Tools', scope: 'build', keys: [['p', { do: 'pickFaces' }]] },
  { label: 'These keys', group: 'Tools', scope: 'look', keys: [['shift+/', { do: 'keys' }]] },
  { label: 'Close what is open, then clear the selection', group: 'Tools', scope: 'window', sw: true, keys: [['escape', null]] },
  { label: 'Go to a place of the top bar', group: 'Tools', scope: 'window', keys: [['1…8', null]] },
];

/** Which scopes each 3D place has; the other places have none of these keys. */
const SCOPES: Partial<Record<Workspace, KeyScope[]>> = {
  assembly: ['view', 'look', 'build'],
  motion: ['view', 'look'],
  controls: ['view'],
};

/** The rows a place has, for the list of keys. */
export const rowsFor = (workspace: Workspace): KeyRow[] => ROBOT_KEYS.filter((row) => row.scope === 'window' || SCOPES[workspace]?.includes(row.scope));

/** What a chord does in a place, if it is one of these keys there. */
export function robotKey(chord: string, workspace: Workspace): RobotAction | null {
  const scopes = SCOPES[workspace];
  if (!scopes) return null;
  for (const row of ROBOT_KEYS) {
    if (!scopes.includes(row.scope)) continue;
    const hit = row.keys.find(([c]) => c === chord);
    if (hit) return hit[1];
  }
  return null;
}

/**
 * A key as a chord: `ctrl+shift+z`. A letter or digit is named by what it says on the key in the layout in use
 * when that is a Latin letter, else by where it is (a Persian layout gives "ب" for F): the keys work in any layout.
 */
export function chordOf(e: { key: string; code: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): string {
  const letter = /^Key([A-Z])$/.exec(e.code);
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
  const name = /^[a-z]$/i.test(e.key)
    ? e.key.toLowerCase()
    : letter
      ? letter[1].toLowerCase()
      : digit
        ? digit[1]
        : e.code === 'Slash'
          ? '/'
          : e.code === 'Space' || e.key === ' '
            ? 'space'
            : e.key.toLowerCase();
  return `${e.ctrlKey || e.metaKey ? 'ctrl+' : ''}${e.shiftKey ? 'shift+' : ''}${e.altKey ? 'alt+' : ''}${name}`;
}

const NAMES: Record<string, string> = {
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  space: 'Space',
  delete: 'Del',
  backspace: 'Backspace',
  tab: 'Tab',
  contextmenu: 'Menu key',
  escape: 'Esc',
};

/** A chord as it is written on the keys: `Ctrl+Shift+Z`, `Shift+←`, `?`. */
export function keyLabel(chord: string): string {
  if (chord === 'shift+/') return '?';
  return chord
    .split('+')
    .map((part) => NAMES[part] ?? (part.length === 1 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('+');
}
