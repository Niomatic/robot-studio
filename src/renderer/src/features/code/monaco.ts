import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/cpp/register';
import 'monaco-editor/languages/definitions/python/register';
// JSON with its own worker (the language starts it itself): the project's files, read in the Project place.
import 'monaco-editor/languages/features/json/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import type { Theme } from '@core/types';

/**
 * Monaco — the editor of VS Code — set up once for the studio: every editing feature,
 * the two languages firmware is written in (and JSON, the project's own files), and a theme built from the design tokens
 * for each of the window's two themes. Nothing else in the app imports monaco-editor.
 */

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

const defined = new Set<Theme>();

/** A token's colour as the #rrggbbaa Monaco understands: what it cannot parse it draws bright red. */
function hex(css: string): string {
  const parts = /^rgba?\(([^)]+)\)$/.exec(css)?.[1].split(/[\s,/]+/).filter(Boolean);
  if (!parts) return css;
  const byte = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
  return `#${byte(Number(parts[0]))}${byte(Number(parts[1]))}${byte(Number(parts[2]))}${byte(Number(parts[3] ?? 1) * 255)}`;
}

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
  monaco.editor.defineTheme(name, {
    base: theme === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': token('--bg-0'),
      'editorGutter.background': token('--bg-0'),
      'editor.foreground': token('--text'),
      'editorLineNumber.foreground': token('--text-3'),
      'editorLineNumber.activeForeground': token('--text-2'),
      'editorWidget.background': token('--bg-2'),
      'editorWidget.border': token('--line-strong'),
      'input.background': token('--bg-1'),
      focusBorder: token('--accent'),
    },
  });
  return name;
}

export type EditorLanguage = 'cpp' | 'python' | 'json' | 'plaintext';

export const languageId = (language: EditorLanguage): string => language;

export { monaco };
