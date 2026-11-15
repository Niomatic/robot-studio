import type * as Monaco from 'monaco-editor/editor/editor.api';
import { KEYMAP, MONACO_REMOVED, parseKeys } from '../model/keymap';

type Api = typeof Monaco;

const CODES: Record<string, string> = {
  '/': 'Slash', '.': 'Period', 'NumPad+': 'NumpadAdd', 'NumPad-': 'NumpadSubtract', Up: 'UpArrow', Down: 'DownArrow', Left: 'LeftArrow', Right: 'RightArrow', '-': 'Minus', '=': 'Equal',
};

/** A chord of the keymap as Monaco's number, or null when Monaco has no key of that name. */
export function monacoKey(m: Api, keys: string): number | null {
  const k = parseKeys(keys);
  const name = CODES[k.key] ?? (/^[A-Z]$/.test(k.key) ? `Key${k.key}` : /^\d$/.test(k.key) ? `Digit${k.key}` : k.key);
  const code = (m.KeyCode as unknown as Record<string, number>)[name];
  if (code === undefined) return null;
  return (k.ctrl ? m.KeyMod.CtrlCmd : 0) | (k.alt ? m.KeyMod.Alt : 0) | (k.shift ? m.KeyMod.Shift : 0) | code;
}

/**
 * JetBrains' keys in every editor of the window (brief 116): Monaco's own bindings that JetBrains
 * gives to something else are taken off first, then the editor rows of the keymap are bound.
 */
export function jetbrainsRules(m: Api): Monaco.editor.IKeybindingRule[] {
  const rules: Monaco.editor.IKeybindingRule[] = [];
  for (const r of MONACO_REMOVED) {
    const keybinding = monacoKey(m, r.keys);
    if (keybinding !== null) rules.push({ keybinding, command: `-${r.command}` });
  }
  for (const b of KEYMAP) {
    // Our own editor actions (robot.*) are bound by each editor that adds them (editor/navigation.ts).
    if (!b.editor || b.editor.startsWith('robot.')) continue;
    for (const keys of b.keys) {
      const keybinding = monacoKey(m, keys);
      if (keybinding !== null) rules.push({ keybinding, command: b.editor, when: 'editorTextFocus' });
    }
  }
  return rules;
}
