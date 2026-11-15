import { describe, expect, it } from 'vitest';
import { KEYMAP, MONACO_REMOVED, canonical, chordOf, parseKeys, placeActionOf } from './keymap';

describe('the JetBrains keymap of the Code place', () => {
  it('gives every key one meaning', () => {
    const seen = new Map<string, string>();
    for (const b of KEYMAP) {
      for (const k of b.keys) {
        const key = canonical(k);
        expect(seen.get(key), `${k} is both ${seen.get(key)} and ${b.id}`).toBeUndefined();
        seen.set(key, b.id);
      }
    }
  });

  it('reads chords the way the table writes them', () => {
    expect(parseKeys('Ctrl+Alt+Shift+N')).toEqual({ ctrl: true, alt: true, shift: true, key: 'N' });
    expect(parseKeys('Ctrl+NumPad+')).toEqual({ ctrl: true, alt: false, shift: false, key: 'NumPad+' });
    expect(parseKeys('Ctrl+/')).toEqual({ ctrl: true, alt: false, shift: false, key: '/' });
    expect(canonical('Shift+Alt+Up')).toBe('Alt+Shift+Up');
    expect(chordOf({ ctrlKey: true, altKey: true, shiftKey: true, code: 'KeyN' })).toBe('Ctrl+Alt+Shift+N');
    expect(chordOf({ ctrlKey: true, altKey: false, shiftKey: false, code: 'NumpadSubtract' })).toBe('Ctrl+NumPad-');
  });

  it('sends JetBrains\' place keys to the place and leaves editing keys to the editor', () => {
    expect(placeActionOf({ ctrlKey: true, altKey: false, shiftKey: false, code: 'KeyE' })).toBe('recentFiles');
    expect(placeActionOf({ ctrlKey: false, altKey: true, shiftKey: false, code: 'Digit1' })).toBe('tool:project');
    expect(placeActionOf({ ctrlKey: false, altKey: false, shiftKey: true, code: 'F6' })).toBe('rename');
    expect(placeActionOf({ ctrlKey: true, altKey: false, shiftKey: false, code: 'KeyD' })).toBeNull();
    expect(KEYMAP.find((b) => b.keys.includes('Ctrl+D'))?.editor).toBe('editor.action.copyLinesDownAction');
  });

  it('only takes Monaco keys off that JetBrains uses for something else', () => {
    const ours = new Set(KEYMAP.flatMap((b) => b.keys.map(canonical)));
    // JetBrains' F1 (help), Alt+F12 (terminal) and Shift+F12 (default layout) do things this place does not have.
    const reserved = new Set(['F1', 'Alt+F12', 'Shift+F12']);
    for (const r of MONACO_REMOVED) if (!reserved.has(r.keys)) expect(ours.has(canonical(r.keys)), r.keys).toBe(true);
  });
});
