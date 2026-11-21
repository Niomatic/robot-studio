import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/features/register.all';
// JSON with its own worker (the language starts it itself): the project's files, read in the Project place.
import 'monaco-editor/languages/features/json/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import type { Theme } from '@core/types';
import { jetbrainsRules } from './editor/keybindings';
import { registerLanguages } from './editor/languages';
import { settingNow } from '@/state/settings';
import { useApp } from '@/state/store';

/**
 * Monaco — the editor of VS Code — set up once for the studio: every editing feature, the two
 * languages firmware is written in (and JSON, the project's own files), JetBrains' keys (brief 116)
 * and a theme built from the design tokens for each of the window's two themes. Nothing else in
 * the app imports monaco-editor.
 */

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

registerLanguages(monaco);
const keys = monaco.editor.addKeybindingRules(jetbrainsRules(monaco));

const defined = new Set<Theme>();

/** A token's colour as the #rrggbbaa Monaco understands: what it cannot parse it draws bright red. */
function hex(css: string): string {
  const parts = /^rgba?\(([^)]+)\)$/.exec(css)?.[1].split(/[\s,/]+/).filter(Boolean);
  if (!parts) return css;
  const byte = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
  return `#${byte(Number(parts[0]))}${byte(Number(parts[1]))}${byte(Number(parts[2]))}${byte(Number(parts[3] ?? 1) * 255)}`;
}

/** The colour of a token rule: hex without '#', its alpha dropped when opaque. */
const ruleColour = (value: string): string => value.replace(/^#/, '').replace(/^([0-9a-f]{6})ff$/i, '$1');

/**
 * The editor theme of a window theme. Monaco wants plain colours, so they are read from
 * the tokens instead of being repeated here — when that theme is first shown, not when
 * this module loads: only then does the page carry the theme's colours.
 */
export function studioTheme(theme: Theme): string {
  const name = `robot-studio-${theme}`;
  if (defined.has(theme)) return name;
  defined.add(theme);
  const css = getComputedStyle(document.documentElement);
  const token = (id: string) => hex(css.getPropertyValue(id).trim());
  const colour = (id: string) => ruleColour(token(id));
  const rule = (tokens: string[], id: string, fontStyle?: string) => tokens.map((t) => ({ token: t, foreground: colour(id), ...(fontStyle ? { fontStyle } : {}) }));
  monaco.editor.defineTheme(name, {
    base: theme === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      // Monarch's tokens (every language) …
      { token: '', foreground: colour('--syn-text') },
      ...rule(['keyword', 'keyword.flow'], '--syn-keyword'),
      ...rule(['string', 'string.escape', 'string.include.identifier'], '--syn-string'),
      ...rule(['number', 'number.float', 'number.hex', 'number.octal', 'number.binary'], '--syn-number'),
      ...rule(['comment', 'comment.doc'], '--syn-comment', 'italic'),
      ...rule(['keyword.directive', 'keyword.directive.include', 'annotation', 'tag'], '--syn-macro'),
      ...rule(['type', 'type.identifier', 'type.declaration'], '--syn-type'),
      ...rule(['function', 'function.declaration'], '--syn-function'),
      ...rule(['constant'], '--syn-constant', 'italic'),
      ...rule(['builtin'], '--syn-builtin'),
      ...rule(['variable.self'], '--syn-self'),
      ...rule(['string.doc'], '--syn-doc', 'italic'),
      // … and clangd's semantic tokens over them.
      ...rule(['function', 'method'], '--syn-function'),
      ...rule(['macro'], '--syn-macro'),
      ...rule(['property'], '--syn-field'),
      ...rule(['variable.readonly', 'enumMember'], '--syn-constant', 'italic'),
      ...rule(['namespace', 'type', 'class', 'struct', 'enum', 'interface', 'typeParameter', 'concept'], '--syn-type'),
      ...rule(['comment'], '--syn-comment'),
      // A name clangd knows to be a variable or a parameter is plain text, whatever the grammar guessed.
      ...rule(['variable', 'parameter'], '--syn-text'),
    ],
    colors: {
      'editor.background': token('--ide-editor'),
      'editorGutter.background': token('--ide-editor'),
      'editor.foreground': token('--syn-text'),
      'editor.lineHighlightBackground': token('--ide-curline'),
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': token('--text-3'),
      'editorLineNumber.activeForeground': token('--text-2'),
      'editor.wordHighlightBackground': token('--ide-usage'),
      'editor.wordHighlightStrongBackground': token('--ide-usage'),
      'editorInlayHint.foreground': token('--ide-hint'),
      'editorInlayHint.background': token('--ide-hint-bg'),
      'editorCodeLens.foreground': token('--text-3'),
      'editorWidget.background': token('--bg-2'),
      'editorWidget.border': token('--line-strong'),
      'editorHoverWidget.background': token('--bg-2'),
      'editorHoverWidget.border': token('--line-strong'),
      'peekViewEditor.background': token('--ide-chrome'),
      'peekViewResult.background': token('--ide-chrome'),
      'peekViewTitle.background': token('--ide-chrome'),
      'input.background': token('--bg-1'),
      focusBorder: token('--accent'),
    },
  });
  return name;
}

export type EditorLanguage = 'cpp' | 'python' | 'json' | 'plaintext';

export const languageId = (language: EditorLanguage): string => language;

/** The editor options every source editor of the studio shares. */
export function editorOptions(dockPadding = false): monaco.editor.IStandaloneEditorConstructionOptions {
  const style = getComputedStyle(document.documentElement);
  const dockClearance = dockPadding ? Number.parseFloat(style.getPropertyValue('--workspace-dock-clearance')) : 0;
  return {
    automaticLayout: true,
    fontFamily: style.getPropertyValue('--mono').trim(),
    ...(dockClearance > 0 ? { padding: { bottom: dockClearance } } : {}),
    ...settingOptions(),
    tabSize: 2,
    scrollBeyondLastLine: true,
    renderLineHighlight: 'line',
    fixedOverflowWidgets: true,
    glyphMargin: true,
    'semanticHighlighting.enabled': true,
    codeLens: true,
    stickyScroll: { enabled: true },
    bracketPairColorization: { enabled: false },
    guides: { indentation: true },
  };
}

/** What the person's settings say of the editor (brief 180): its font, wrapping, the minimap, parameter names in calls. */
function settingOptions(): monaco.editor.IEditorOptions {
  const size = settingNow('code.fontSize');
  return {
    fontSize: size,
    lineHeight: Math.round(size * 1.54),
    wordWrap: settingNow('code.wordWrap') ? 'on' : 'off',
    minimap: { enabled: settingNow('code.minimap') },
    inlayHints: { enabled: settingNow('code.parameterHints') ? 'on' : 'off' },
  };
}

// A setting changed in the Settings place reaches every editor that is open, at once.
const editorKey = (): string => JSON.stringify(settingOptions());
let applied = editorKey();
const stopFollowing = useApp.subscribe(() => {
  const now = editorKey();
  if (now === applied) return;
  applied = now;
  for (const editor of monaco.editor.getEditors()) editor.updateOptions(settingOptions());
});

if (import.meta.hot) import.meta.hot.dispose(() => { keys.dispose(); stopFollowing(); });

export { monaco };
