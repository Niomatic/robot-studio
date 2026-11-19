/**
 * The keys of the Code place: JetBrains' default Windows keymap (IntelliJ IDEA 2026.3,
 * jetbrains.com/help/idea/reference-keymap-win-default.html) — brief 116. One table: a row
 * with `editor` is a command of Monaco, bound in the editor; any other row is an action of
 * the place, taken before the editor sees the key; an editor row whose command is `robot.*` is an
 * action of ours, bound in each editor (editor/navigation.ts). Rows marked `jb` are JetBrains defaults
 * that page does not list (Go to Class, Recent Locations, Close tab …).
 */

export type KeyGroup = 'Search and go to' | 'Code' | 'Edit' | 'Refactor' | 'Build and upload' | 'Tool windows';

export interface KeyBinding {
  /** A place action, or for an editor row a name of our own (the Monaco command is `editor`). */
  id: string;
  label: string;
  /** "Ctrl+Shift+A"; "Shift Shift" is a double tap. */
  keys: string[];
  group: KeyGroup;
  /** The Monaco command that does it. */
  editor?: string;
  /** A JetBrains default not on the 2026.3 page. */
  jb?: true;
}

const place = (id: string, label: string, keys: string[], group: KeyGroup, jb?: true): KeyBinding => ({ id, label, keys, group, ...(jb ? { jb } : {}) });
const edit = (editor: string, label: string, keys: string[], group: KeyGroup): KeyBinding => ({ id: editor, label, keys, group, editor });

export const KEYMAP: KeyBinding[] = [
  place('searchEverywhere', 'Search Everywhere', ['Shift Shift'], 'Search and go to'),
  place('findAction', 'Find Action', ['Ctrl+Shift+A'], 'Search and go to'),
  place('gotoFile', 'Go to File', ['Ctrl+Shift+N'], 'Search and go to'),
  place('gotoSymbol', 'Go to Symbol', ['Ctrl+Alt+Shift+N', 'Ctrl+N'], 'Search and go to'),
  place('recentFiles', 'Recent Files', ['Ctrl+E', 'Ctrl+Tab'], 'Search and go to'),
  place('fileStructure', 'File Structure', ['Ctrl+F12'], 'Search and go to'),
  edit('editor.action.gotoLine', 'Go to Line:Column', ['Ctrl+G'], 'Search and go to'),
  place('back', 'Back', ['Ctrl+Alt+Left'], 'Search and go to'),
  place('forward', 'Forward', ['Ctrl+Alt+Right'], 'Search and go to'),
  place('lastEdit', 'Last Edit Location', ['Ctrl+Shift+Backspace'], 'Search and go to'),
  place('selectIn', 'Select in Project', ['Alt+F1'], 'Search and go to'),
  place('findInFiles', 'Find in Files', ['Ctrl+Shift+F', 'Ctrl+Shift+R'], 'Search and go to'),

  edit('editor.action.revealDefinition', 'Go to Declaration', ['Ctrl+B'], 'Code'),
  edit('editor.action.goToImplementation', 'Go to Implementation', ['Ctrl+Alt+B'], 'Code'),
  edit('editor.action.goToTypeDefinition', 'Go to Type Declaration', ['Ctrl+Shift+B'], 'Code'),
  edit('robot.quickDefinition', 'Quick Definition', ['Ctrl+Shift+I'], 'Code'),
  edit('editor.action.showHover', 'Quick Documentation', ['Ctrl+Q'], 'Code'),
  edit('editor.action.triggerParameterHints', 'Parameter Info', ['Ctrl+P'], 'Code'),
  place('findUsages', 'Find Usages', ['Alt+F7'], 'Code'),
  edit('robot.showUsages', 'Show Usages', ['Ctrl+Alt+F7'], 'Code'),
  edit('editor.action.wordHighlight.trigger', 'Highlight Usages in File', ['Ctrl+Shift+F7'], 'Code'),
  edit('editor.action.quickFix', 'Show Context Actions', ['Alt+Enter'], 'Code'),
  edit('robot.nextProblem', 'Next Problem', ['F2'], 'Code'),
  edit('robot.prevProblem', 'Previous Problem', ['Shift+F2'], 'Code'),
  edit('editor.action.triggerSuggest', 'Basic Completion', ['Ctrl+Space', 'Ctrl+Shift+Space'], 'Code'),
  place('toggleBookmark', 'Toggle Bookmark', ['F11'], 'Code'),

  edit('editor.action.copyLinesDownAction', 'Duplicate Line', ['Ctrl+D'], 'Edit'),
  // Ctrl+Y is Redo in every place of the studio (brief 191), the editor too; Delete Line takes VS Code's key.
  edit('editor.action.deleteLines', 'Delete Line', ['Ctrl+Shift+K'], 'Edit'),
  edit('editor.action.joinLines', 'Join Lines', ['Ctrl+Shift+J'], 'Edit'),
  edit('editor.action.commentLine', 'Comment with Line Comment', ['Ctrl+/'], 'Edit'),
  edit('editor.action.blockComment', 'Comment with Block Comment', ['Ctrl+Shift+/'], 'Edit'),
  edit('editor.action.moveLinesUpAction', 'Move Line Up', ['Alt+Shift+Up', 'Ctrl+Shift+Up'], 'Edit'),
  edit('editor.action.moveLinesDownAction', 'Move Line Down', ['Alt+Shift+Down', 'Ctrl+Shift+Down'], 'Edit'),
  edit('editor.action.smartSelect.expand', 'Extend Selection', ['Ctrl+W'], 'Edit'),
  edit('editor.action.smartSelect.shrink', 'Shrink Selection', ['Ctrl+Shift+W'], 'Edit'),
  edit('editor.action.addSelectionToNextFindMatch', 'Add Selection for Next Occurrence', ['Alt+J'], 'Edit'),
  edit('editor.action.selectHighlights', 'Select All Occurrences', ['Ctrl+Alt+Shift+J'], 'Edit'),
  edit('editor.fold', 'Collapse', ['Ctrl+NumPad-', 'Ctrl+.'], 'Edit'),
  edit('editor.unfold', 'Expand', ['Ctrl+NumPad+'], 'Edit'),
  edit('editor.foldAll', 'Collapse All', ['Ctrl+Shift+NumPad-'], 'Edit'),
  edit('editor.unfoldAll', 'Expand All', ['Ctrl+Shift+NumPad+'], 'Edit'),
  edit('actions.find', 'Find', ['Ctrl+F'], 'Edit'),
  edit('editor.action.startFindReplaceAction', 'Replace', ['Ctrl+R'], 'Edit'),

  place('rename', 'Rename', ['Shift+F6'], 'Refactor'),
  edit('editor.action.formatDocument', 'Reformat Code', ['Ctrl+Alt+L'], 'Refactor'),

  place('build', 'Build (a sketch)', ['Ctrl+F9'], 'Build and upload'),
  place('run', 'Run (Python) / Upload (a sketch)', ['Shift+F10'], 'Build and upload'),
  place('stop', 'Stop', ['Ctrl+F2'], 'Build and upload'),

  place('tool:project', 'Project', ['Alt+1'], 'Tool windows'),
  place('tool:bookmarks', 'Bookmarks', ['Alt+2', 'Shift+F11'], 'Tool windows'),
  place('tool:find', 'Find', ['Alt+3'], 'Tool windows'),
  place('tool:run', 'Run', ['Alt+4'], 'Tool windows'),
  place('tool:problems', 'Problems', ['Alt+6'], 'Tool windows'),
  place('tool:structure', 'Structure', ['Alt+7'], 'Tool windows'),
  place('tool:build', 'Build', ['Alt+0'], 'Tool windows', true),
  place('hideAll', 'Hide All Tool Windows', ['Ctrl+Shift+F12'], 'Tool windows'),
  place('lastTool', 'Jump to Last Tool Window', ['F12'], 'Tool windows'),
  place('hideActive', 'Hide Active Tool Window', ['Shift+Escape'], 'Tool windows', true),
  place('closeTab', 'Close Tab', ['Ctrl+F4'], 'Tool windows', true),
];

/** Monaco's own bindings that JetBrains gives to something else: taken off, so one key does one thing. */
export const MONACO_REMOVED: { keys: string; command: string }[] = [
  { keys: 'Ctrl+D', command: 'editor.action.addSelectionToNextFindMatch' },
  { keys: 'F2', command: 'editor.action.rename' },
  { keys: 'F12', command: 'editor.action.revealDefinition' },
  { keys: 'Ctrl+F12', command: 'editor.action.goToImplementation' },
  { keys: 'Ctrl+Shift+F12', command: 'editor.action.peekImplementation' },
  { keys: 'Alt+F12', command: 'editor.action.peekDefinition' },
  { keys: 'Shift+F12', command: 'editor.action.goToReferences' },
  { keys: 'Alt+Shift+Up', command: 'editor.action.copyLinesUpAction' },
  { keys: 'Alt+Shift+Down', command: 'editor.action.copyLinesDownAction' },
  { keys: 'Ctrl+Shift+Space', command: 'editor.action.triggerParameterHints' },
  { keys: 'F1', command: 'editor.action.quickCommand' },
  { keys: 'Alt+F1', command: 'editor.action.showAccessibilityHelp' },
];

/** The key of a keyboard event as the table writes it ("Ctrl+Alt+Shift+N"); `code` keeps it layout-independent. */
export function chordOf(e: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey?: boolean; code: string }): string {
  return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${keyName(e.code)}`;
}

const NAMES: Record<string, string> = {
  Slash: '/', NumpadDivide: '/', Period: '.', NumpadAdd: 'NumPad+', NumpadSubtract: 'NumPad-', ArrowUp: 'Up', ArrowDown: 'Down',
  ArrowLeft: 'Left', ArrowRight: 'Right', NumpadEnter: 'Enter', Minus: '-', Equal: '=',
};

export function keyName(code: string): string {
  return /^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : NAMES[code] ?? code;
}

/** "Ctrl+Alt+Shift+N" taken apart, its modifiers in any order. */
export function parseKeys(keys: string): { ctrl: boolean; alt: boolean; shift: boolean; key: string } {
  const parts = keys.split('+');
  // "Ctrl+NumPad+" ends in an empty part: the key is "NumPad+".
  const key = parts[parts.length - 1] === '' ? `${parts.splice(-2, 2)[0]}+` : parts.pop()!;
  const mods = new Set(parts);
  return { ctrl: mods.has('Ctrl'), alt: mods.has('Alt'), shift: mods.has('Shift'), key };
}

/** The same chord written in the table's order, so two ways of writing it compare equal. */
export function canonical(keys: string): string {
  const k = parseKeys(keys);
  return `${k.ctrl ? 'Ctrl+' : ''}${k.alt ? 'Alt+' : ''}${k.shift ? 'Shift+' : ''}${k.key}`;
}

const PLACE_KEYS = new Map(KEYMAP.filter((b) => !b.editor).flatMap((b) => b.keys.filter((k) => !k.includes(' ')).map((k) => [canonical(k), b.id] as const)));

/** The place action a key event asks for, or null when the key belongs to the editor (or to nobody). */
export function placeActionOf(e: Parameters<typeof chordOf>[0]): string | null {
  return PLACE_KEYS.get(chordOf(e)) ?? null;
}

/** How a key is shown to a person. */
export const showKeys = (b: KeyBinding): string => b.keys[0];
