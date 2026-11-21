import { useEffect, useRef } from 'react';
import { useApp } from '@/state/store';
import { editorOptions, monaco, studioTheme } from '../monaco';
import { place } from '../ide/actions';
import { useCode } from '../ide/codeStore';
import { ensureModel, isGenerated, refKey, sameRef } from './sources';
import { NavigationPopups } from '../popups/NavigationPopups';
import { attachNavigation } from './navigation';
import { useDecorations } from './useDecorations';
import { useSymbolsSync } from './useSymbolsSync';
import './providers';

/** Where each tab was scrolled and where its caret stood, so a tab opens again as it was left. */
const viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();

/**
 * The one editor of the Code place: it shows the model of the tab that is open and keeps each
 * tab's view, follows the window's theme, reports the caret, and goes where it is asked to.
 */
export function CodeEditor() {
  const host = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const active = useCode((s) => s.active);
  const reveal = useCode((s) => s.reveal);
  const theme = useApp((s) => s.theme);
  const projectId = useApp((s) => s.project?.id);

  useEffect(() => {
    const editor = monaco.editor.create(host.current!, { ...editorOptions(true), model: null, theme: studioTheme(useApp.getState().theme) });
    editorRef.current = editor;
    place.editor = editor;
    const cursor = editor.onDidChangeCursorPosition((e) => useCode.getState().setCaret(e.position.lineNumber, e.position.column));
    const navigation = attachNavigation(editor);
    return () => {
      cursor.dispose();
      navigation.dispose();
      const model = editor.getModel();
      if (model) viewStates.set(model.uri.toString(), editor.saveViewState());
      editor.setModel(null);
      editor.dispose();
      if (place.editor === editor) place.editor = null;
      editorRef.current = null;
    };
  }, []);

  useEffect(() => monaco.editor.setTheme(studioTheme(theme)), [theme]);

  // The tab that is open: its model, its view as it was left, read only when it is generated.
  useEffect(() => {
    const editor = editorRef.current;
    const project = useApp.getState().project;
    if (!editor) return;
    const before = editor.getModel();
    if (before) viewStates.set(before.uri.toString(), editor.saveViewState());
    const model = active ? ensureModel(active) : null;
    if (model === before) return;
    editor.setModel(model);
    if (!model || !active || !project) return;
    const view = viewStates.get(model.uri.toString());
    if (view) editor.restoreViewState(view);
    editor.updateOptions({ readOnly: isGenerated(project, active) });
    useCode.getState().setCaret(editor.getPosition()?.lineNumber ?? 1, editor.getPosition()?.column ?? 1);
    editor.focus();
  }, [active?.partId, active?.path, projectId]);

  useSymbolsSync();
  useDecorations(active);

  // Asked to show a place (a usage, a problem, a step of a motion): go there and look at it.
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model || !reveal || !sameRef(reveal, active) || refKey(reveal) !== refKey(active!)) return;
    const line = Math.min(Math.max(1, reveal.line), model.getLineCount());
    const column = Math.min(Math.max(1, reveal.column), model.getLineMaxColumn(line));
    editor.setPosition({ lineNumber: line, column });
    editor.revealPositionInCenterIfOutsideViewport({ lineNumber: line, column });
    editor.focus();
  }, [reveal, active?.partId, active?.path]);

  return (
    <>
      <div className="ide-editor-host" ref={host} />
      <NavigationPopups />
    </>
  );
}
