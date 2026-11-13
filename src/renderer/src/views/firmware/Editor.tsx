import { indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';
import type { BuildDiagnostic } from '@core/protocol';

const chrome = EditorView.theme(
  {
    '&': { backgroundColor: 'var(--bg-0)', height: '100%' },
    '.cm-gutters': { backgroundColor: 'var(--bg-0)', border: 'none', color: 'var(--text-3)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text-2)' },
    '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.025)' },
  },
  { dark: true },
);

export interface Reveal {
  line: number;
  column?: number;
  /** Changes on every request so the same line can be revealed twice. */
  nonce: number;
}

interface EditorProps {
  value: string;
  language: 'cpp' | 'python';
  readOnly: boolean;
  /** Compiler messages for this file, shown in the gutter and under the text. */
  diagnostics: BuildDiagnostic[];
  reveal: Reveal | null;
  /** Called with the full text after every local edit. */
  onEdit(text: string): void;
  /** True while a local edit has not reached the server yet — remote text must not overwrite it. */
  isPending(): boolean;
  /** The text most recently sent to the server (its echo is ignored). */
  lastSent(): string | null;
}

/** Offset of a 1-based line/column, clamped to the document. */
function offsetOf(state: EditorState, line: number, column = 1): { from: number; to: number } {
  const l = state.doc.line(Math.min(Math.max(1, line), state.doc.lines));
  const from = Math.min(l.from + Math.max(0, column - 1), l.to);
  return { from: from < l.to ? from : l.from, to: l.to };
}

/** One source file in CodeMirror. Create it with a `key` per file: it is not reused across files. */
export function Editor({ value, language, readOnly, diagnostics, reveal, onEdit, isPending, lastSent }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const remote = useRef(false);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          language === 'python' ? python() : cpp(),
          lintGutter(),
          oneDark,
          chrome,
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !remote.current) onEditRef.current(u.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Text changed on the server (an agent wrote the file, undo/redo, regenerated pin map).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value || isPending() || value === lastSent()) return;
    remote.current = true;
    view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    remote.current = false;
  }, [value, isPending, lastSent]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const marks: Diagnostic[] = diagnostics.map((d) => ({ ...offsetOf(view.state, d.line, d.column), severity: d.severity, message: d.message }));
    view.dispatch(setDiagnostics(view.state, marks));
  }, [diagnostics, value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !reveal) return;
    const { from } = offsetOf(view.state, reveal.line, reveal.column);
    view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
    view.focus();
  }, [reveal]);

  return <div className="editor-host" ref={host} />;
}
