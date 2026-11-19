import { describe, expect, it } from 'vitest';
import { chordOf, keyLabel, robotKey, rowsFor, ROBOT_KEYS } from './keymap';

const key = (key: string, code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({ key, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

describe('the keys of the 3D view (brief 144)', () => {
  it('has SolidWorks\' default keys where SolidWorks has one', () => {
    expect(robotKey('ctrl+z', 'assembly')).toEqual({ do: 'undo' });
    expect(robotKey('ctrl+y', 'assembly')).toEqual({ do: 'redo' });
    expect(robotKey('ctrl+c', 'assembly')).toEqual({ do: 'copy' });
    expect(robotKey('ctrl+v', 'assembly')).toEqual({ do: 'paste' });
    expect(robotKey('ctrl+1', 'assembly')).toEqual({ do: 'view', view: 'front' });
    expect(robotKey('ctrl+5', 'assembly')).toEqual({ do: 'view', view: 'top' });
    expect(robotKey('ctrl+7', 'assembly')).toEqual({ do: 'view', view: 'isometric' });
    expect(robotKey('ctrl+8', 'assembly')).toEqual({ do: 'normal' });
    expect(robotKey('space', 'assembly')).toEqual({ do: 'orientMenu' });
    // SolidWorks' View Selector (brief 186), wherever the camera can be turned.
    for (const place of ['assembly', 'motion', 'controls'] as const) expect(robotKey('ctrl+space', place)).toEqual({ do: 'selector' });
    expect(chordOf(key(' ', 'Space', { ctrlKey: true }))).toBe('ctrl+space');
    // Ctrl held alone is listed, and the view acts on it itself: no chord of a key press is it.
    for (const place of ['assembly', 'motion', 'controls'] as const) expect(rowsFor(place).some((row) => row.keys.some(([chord]) => chord === 'ctrl'))).toBe(true);
    expect(chordOf(key('Control', 'ControlLeft', { ctrlKey: true }))).not.toBe('ctrl');
    expect(robotKey('f', 'assembly')).toEqual({ do: 'fit' });
    expect(robotKey('z', 'assembly')).toMatchObject({ do: 'zoom' });
    expect((robotKey('z', 'assembly') as { factor: number }).factor).toBeGreaterThan(1);
    expect((robotKey('shift+z', 'assembly') as { factor: number }).factor).toBeLessThan(1);
    expect(robotKey('tab', 'assembly')).toEqual({ do: 'hide' });
    expect(robotKey('shift+tab', 'assembly')).toEqual({ do: 'show' });
    expect(robotKey('s', 'assembly')).toEqual({ do: 'shortcutBar' });
    expect(robotKey('shift+f10', 'assembly')).toEqual({ do: 'menu' });
  });

  it('turns the model with the arrows — 15° a press, 90° with Shift — and moves it with Ctrl', () => {
    expect(robotKey('arrowleft', 'assembly')).toEqual({ do: 'turn', left: 15, up: 0 });
    expect(robotKey('arrowup', 'assembly')).toEqual({ do: 'turn', left: 0, up: 15 });
    expect(robotKey('shift+arrowright', 'assembly')).toEqual({ do: 'turn', left: -90, up: 0 });
    expect(robotKey('ctrl+arrowdown', 'assembly')).toEqual({ do: 'pan', right: 0, up: -0.1 });
  });

  it('gives each chord one meaning in each place', () => {
    for (const workspace of ['assembly', 'motion', 'controls'] as const) {
      const chords = rowsFor(workspace).flatMap((row) => row.keys.map(([chord]) => chord));
      expect(new Set(chords).size).toBe(chords.length);
    }
  });

  it('builds the robot in the Robot place only, and only moves the camera in control mode', () => {
    expect(robotKey('a', 'assembly')).toEqual({ do: 'add' });
    expect(robotKey('a', 'motion')).toBeNull();
    expect(robotKey('ctrl+c', 'motion')).toEqual({ do: 'copy' });
    expect(robotKey('ctrl+c', 'controls')).toBeNull();
    expect(robotKey('delete', 'controls')).toBeNull();
    expect(robotKey('ctrl+1', 'controls')).toEqual({ do: 'view', view: 'front' });
    expect(robotKey('ctrl+z', 'schematic')).toBeNull();
    expect(robotKey('ctrl+1', 'code')).toBeNull();
  });

  it('leaves the window\'s own keys to the window', () => {
    expect(robotKey('escape', 'assembly')).toBeNull();
    expect(rowsFor('assembly').some((row) => row.keys.some(([chord]) => chord === 'escape'))).toBe(true);
  });

  it('reads a key in any layout: a Persian layout gives "ب" for F and "۱" for 1', () => {
    expect(chordOf(key('ب', 'KeyF'))).toBe('f');
    expect(chordOf(key('۱', 'Digit1', { ctrlKey: true }))).toBe('ctrl+1');
    expect(chordOf(key('Z', 'KeyZ', { shiftKey: true }))).toBe('shift+z');
    // On an AZERTY keyboard the key that says A is where QWERTY has Q: it is the letter that counts.
    expect(chordOf(key('a', 'KeyQ'))).toBe('a');
    expect(chordOf(key(' ', 'Space'))).toBe('space');
    expect(chordOf(key('?', 'Slash', { shiftKey: true }))).toBe('shift+/');
    expect(chordOf(key('ArrowLeft', 'ArrowLeft', { metaKey: true }))).toBe('ctrl+arrowleft');
    expect(chordOf(key('Tab', 'Tab', { shiftKey: true }))).toBe('shift+tab');
  });

  it('writes a chord as it is on the keys', () => {
    expect(keyLabel('ctrl+shift+z')).toBe('Ctrl+Shift+Z');
    expect(keyLabel('shift+arrowleft')).toBe('Shift+←');
    expect(keyLabel('shift+/')).toBe('?');
    expect(keyLabel('shift+f10')).toBe('Shift+F10');
    expect(keyLabel('delete')).toBe('Del');
  });

  it('says of every row where it works and what it does', () => {
    for (const row of ROBOT_KEYS) {
      expect(row.label).not.toBe('');
      expect(row.keys.length).toBeGreaterThan(0);
      if (row.scope !== 'window') expect(row.keys.every(([, act]) => act !== null)).toBe(true);
    }
  });
});
