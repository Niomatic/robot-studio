import { useEffect, useRef } from 'react';
import type { BuildDiagnostic } from '@core/protocol';
import { useApp } from '@/state/store';
import { editorOptions, languageId, monaco, studioTheme, type EditorLanguage } from './monaco';
import { attachDiagnostics } from './editor/diagnostics';
import { registerSource } from './editor/sources';
import './editor/providers';
import { attachNavigation } from './editor/navigation';
import { NavigationPopups } from './popups/NavigationPopups';

export interface Reveal {
  line: number;
  column?: number;
  /** Changes on every request so the same line can be revealed twice. */
  nonce: number;
}

interface EditorProps {
  sourceFile?: { partId: string; path: string };
  value: string;
  language: EditorLanguage;
  readOnly: boolean;
  /** Compiler messages for this file, shown in the margin and under the text. */
  diagnostics: BuildDiagnostic[];
  reveal: Reveal | null;
  dockPadding?: boolean;
  /** Called with the full text after every local edit. */
  onEdit(text: string): void;
  /** True while a local edit has not reached the server yet — remote text must not overwrite it. */
  isPending(): boolean;
  /** The text most recently sent to the server (its echo is ignored). */
  lastSent(): string | null;
}

/** One file in Monaco, for the Project place's source view. Create it with a `key` per file: it is not reused across files. */
export function Editor({ sourceFile, value, language, readOnly, diagnostics, reveal, dockPadding, onEdit, isPending, lastSent }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const remote = useRef(false);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const theme = useApp((s) => s.theme);

  // The editor follows the window's theme (one theme serves every editor on the page).
  useEffect(() => monaco.editor.setTheme(studioTheme(theme)), [theme]);

  useEffect(() => {
    const editor = monaco.editor.create(host.current!, {
      ...editorOptions(dockPadding),
      value,
      language: languageId(language),
      readOnly,
      theme: studioTheme(useApp.getState().theme),
      scrollBeyondLastLine: false,
    });
    editorRef.current = editor;
    const projectId = useApp.getState().project?.id;
    const model = editor.getModel()!;
    const unregister = sourceFile && projectId ? registerSource(model, { projectId, ...sourceFile }) : () => undefined;
    const stopDiagnostics = sourceFile ? attachDiagnostics(model) : () => undefined;
    const navigation = attachNavigation(editor);
    const stopIntelligence = () => { stopDiagnostics(); unregister(); navigation.dispose(); };
    const changes = editor.onDidChangeModelContent(() => {
      if (!remote.current) onEditRef.current(editor.getValue());
    });
    return () => {
      stopIntelligence();
      changes.dispose();
      const model = editor.getModel();
      editor.setModel(null);
      editor.dispose();
      model?.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Text changed on the server (an agent wrote the file, undo/redo, regenerated pin map).
  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    if (model.getValue() === value || isPending() || value === lastSent()) return;
    remote.current = true;
    // An edit rather than setValue: the cursor and the editor's own undo history survive.
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: value }], () => null);
    remote.current = false;
  }, [value, isPending, lastSent]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    const markers = diagnostics.map((d) => {
      const line = Math.min(Math.max(1, d.line), model.getLineCount());
      return {
        startLineNumber: line,
        startColumn: Math.min(d.column ?? 1, model.getLineMaxColumn(line)),
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
        message: d.message,
        severity: d.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      };
    });
    monaco.editor.setModelMarkers(model, 'build', markers);
  }, [diagnostics, value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !reveal) return;
    const line = Math.min(Math.max(1, reveal.line), editor.getModel()?.getLineCount() ?? 1);
    editor.setPosition({ lineNumber: line, column: reveal.column ?? 1 });
    editor.revealLineInCenter(line);
    editor.focus();
  }, [reveal]);

  return (
    <>
      <div className="editor-host" ref={host} />
      <NavigationPopups />
    </>
  );
}
