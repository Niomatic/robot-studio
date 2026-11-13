import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/cpp/register';
import 'monaco-editor/languages/definitions/python/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';

/**
 * Monaco — the editor of VS Code — set up once for the studio: every editing feature,
 * the two languages firmware is written in, and a theme built from the design tokens.
 * Nothing else in the app imports monaco-editor.
 */

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

export const THEME = 'robot-studio';

let themed = false;

/**
 * Monaco wants plain colours, so they are read from the tokens instead of being repeated
 * here — when the first editor opens, not when this module loads: the stylesheet that
 * defines the tokens is not applied yet at that moment.
 */
export function studioTheme(): string {
  if (themed) return THEME;
  themed = true;
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  monaco.editor.defineTheme(THEME, {
    base: 'vs-dark',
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
  return THEME;
}

export const languageId = (language: 'cpp' | 'python'): string => language;

export { monaco };
