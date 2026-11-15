import { create } from 'zustand';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { KEYMAP } from '../model/keymap';
import { place } from '../ide/actions';
import { useCode } from '../ide/codeStore';
import { query } from './clangd';
import { monacoKey } from './keybindings';
import { ensureModel, sameRef, sourceOf, type SourceRef } from './sources';

/**
 * Going from a name to where it is declared and used, as JetBrains does it (brief 116): Ctrl+Click
 * on a use goes to the declaration; Ctrl+Click on the declaration lists its usages in a small
 * popup of fixed width beside the cursor — never Monaco's peek view across the whole editor.
 * Quick Definition (Ctrl+Shift+I) shows the declaration in a popup of its own size, F2 goes to
 * the next problem and says what it is, and the right-click menu is JetBrains' few entries.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Usage extends SourceRef {
  line: number;
  column: number;
  endColumn?: number;
  text: string;
}

export type NavPopup =
  | { kind: 'usages'; word: string; items: Usage[]; at: Point; editor: monaco.editor.ICodeEditor }
  | { kind: 'definition'; target: Usage; word: string; at: Point; editor: monaco.editor.ICodeEditor }
  | { kind: 'menu'; at: Point; editor: monaco.editor.ICodeEditor };

export const useNav = create<{ popup: NavPopup | null }>(() => ({ popup: null }));
export const closeNav = () => useNav.setState({ popup: null });

type Located = { path?: string; external?: boolean; uri?: string; line: number; column: number; endLine?: number; endColumn?: number };

const toast = (text: string) => useApp.getState().toast('info', text);

/** Where the caret is on the screen: under it, a popup opens. */
export function caretPoint(editor: monaco.editor.ICodeEditor): Point {
  const pos = editor.getPosition();
  const box = editor.getDomNode()?.getBoundingClientRect();
  const at = pos && editor.getScrolledVisiblePosition(pos);
  if (!box || !at) return { x: window.innerWidth / 2 - 200, y: 120 };
  return { x: box.left + at.left, y: box.top + at.top + at.height };
}

/** Goes to a place in a file: in the Code place as a step of its history, elsewhere by sending the Code place there. */
export function goTo(editor: monaco.editor.ICodeEditor, target: SourceRef & { line: number; column?: number }): void {
  closeNav();
  const here = sourceOf(editor.getModel());
  if (place.editor === editor) return useCode.getState().openFile(target, { line: target.line, column: target.column });
  if (here && sameRef(here, target)) {
    editor.setPosition({ lineNumber: target.line, column: target.column ?? 1 });
    editor.revealLineInCenterIfOutsideViewport(target.line);
    editor.focus();
    return;
  }
  useApp.getState().openCode({ partId: target.partId, path: target.path, line: target.line });
}

/** The places clangd gives for a question, in the project's files, with each line's text. */
async function located(model: monaco.editor.ITextModel, kind: 'references' | 'definition', at: monaco.IPosition): Promise<Usage[] | null> {
  const source = sourceOf(model);
  const reply = await query<Located[]>(model, kind, { line: at.lineNumber, column: at.column });
  if (!reply || !source) return null;
  return (reply.result ?? []).flatMap((r) => {
    const ref = r.path ? { partId: source.partId, path: r.path } : null;
    const m = ref && ensureModel(ref);
    return ref && m && r.line <= m.getLineCount() ? [{ ...ref, line: r.line, column: r.column, endColumn: r.endColumn, text: m.getLineContent(r.line) }] : [];
  });
}

const sameSpot = (a: Usage, b: Usage) => sameRef(a, b) && a.line === b.line && a.column === b.column;

/** Show Usages: every use of the name at a position — not its declaration — in the small popup at `at`. */
export async function showUsages(editor: monaco.editor.ICodeEditor, position: monaco.IPosition, at: Point): Promise<void> {
  const model = editor.getModel();
  if (!model) return;
  if (model.getLanguageId() !== 'cpp') return toast('Usages need the C++ language server; Python has none yet.');
  const word = model.getWordAtPosition(position)?.word;
  if (!word) return;
  const [uses, declared] = await Promise.all([located(model, 'references', position), located(model, 'definition', position)]);
  if (!uses) return;
  const items = uses.filter((u) => !(declared ?? []).some((d) => sameSpot(d, u)));
  useNav.setState({ popup: { kind: 'usages', word, items, at, editor } });
}

/** Quick Definition: the declaration of the name at the caret, in a popup of its own size. */
async function quickDefinition(editor: monaco.editor.ICodeEditor): Promise<void> {
  const model = editor.getModel();
  const position = editor.getPosition();
  if (!model || !position) return;
  if (model.getLanguageId() !== 'cpp') return toast('Quick Definition needs the C++ language server; Python has none yet.');
  const word = model.getWordAtPosition(position)?.word ?? '';
  const found = await located(model, 'definition', position);
  if (!found) return;
  if (!found.length) return toast(word ? `${word} is declared in a toolchain header, not in the project.` : 'There is no name here.');
  useNav.setState({ popup: { kind: 'definition', target: found[0], word, at: caretPoint(editor), editor } });
}

/** F2 / Shift+F2: the caret goes to the next problem of the file and its message shows there — no panel opens across the editor. */
function nextProblem(editor: monaco.editor.ICodeEditor, back: boolean): void {
  const model = editor.getModel();
  const pos = editor.getPosition();
  if (!model || !pos) return;
  const markers = monaco.editor
    .getModelMarkers({ resource: model.uri })
    .filter((m) => m.severity >= monaco.MarkerSeverity.Warning)
    .sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn);
  if (!markers.length) return toast('No problems in this file.');
  const after = (m: monaco.editor.IMarker) => m.startLineNumber > pos.lineNumber || (m.startLineNumber === pos.lineNumber && m.startColumn > pos.column);
  const next = back ? ([...markers].reverse().find((m) => !after(m) && !(m.startLineNumber === pos.lineNumber && m.startColumn === pos.column)) ?? markers[markers.length - 1]) : (markers.find(after) ?? markers[0]);
  editor.setPosition({ lineNumber: next.startLineNumber, column: next.startColumn });
  editor.revealLineInCenterIfOutsideViewport(next.startLineNumber);
  editor.focus();
  editor.trigger('robot', 'editor.action.showHover', null);
}

const keysOf = (id: string): number[] => (KEYMAP.find((b) => b.editor === id)?.keys ?? []).map((k) => monacoKey(monaco, k)).filter((k): k is number => k !== null);

/**
 * Gives an editor JetBrains' ways of going about the code. The editor rows of the keymap that are
 * ours (`robot.*`) are bound here, per editor; Monaco's peek views are never reached.
 */
export function attachNavigation(editor: monaco.editor.IStandaloneCodeEditor): monaco.IDisposable {
  editor.updateOptions({
    contextmenu: false,
    definitionLinkOpensInPeek: false,
    gotoLocation: {
      multipleDefinitions: 'goto', multipleTypeDefinitions: 'goto', multipleDeclarations: 'goto', multipleImplementations: 'goto', multipleReferences: 'goto',
      // Ctrl+Click on a declaration does nothing in Monaco: the usages popup below answers it.
      alternativeDefinitionCommand: '', alternativeTypeDefinitionCommand: '', alternativeDeclarationCommand: '', alternativeImplementationCommand: '', alternativeReferenceCommand: '',
    },
  });
  // Monaco's own way to a problem (F8, and "View Problem" in a hover) opens a panel across the
  // editor: here it moves the caret instead, and "View Problem" opens the Problems tool window.
  const markers = editor.getContribution<monaco.editor.IEditorContribution & { showAtMarker(m: monaco.editor.IMarker): void; navigate(next: boolean): Promise<void> }>('editor.contrib.markerController');
  if (markers) {
    markers.showAtMarker = () => {
      if (place.editor === editor) useCode.getState().showTool('problems');
    };
    markers.navigate = async (next) => nextProblem(editor, !next);
  }
  const disposables = [
    editor.addAction({ id: 'robot.showUsages', label: 'Show Usages', keybindings: keysOf('robot.showUsages'), run: (ed) => { const p = ed.getPosition(); if (p) void showUsages(ed, p, caretPoint(ed)); } }),
    editor.addAction({ id: 'robot.quickDefinition', label: 'Quick Definition', keybindings: keysOf('robot.quickDefinition'), run: (ed) => void quickDefinition(ed) }),
    editor.addAction({ id: 'robot.nextProblem', label: 'Next Problem', keybindings: keysOf('robot.nextProblem'), run: (ed) => nextProblem(ed, false) }),
    editor.addAction({ id: 'robot.prevProblem', label: 'Previous Problem', keybindings: keysOf('robot.prevProblem'), run: (ed) => nextProblem(ed, true) }),
    // Ctrl+Click on the declaration itself: its usages, beside the cursor (on a use, Monaco goes to the declaration).
    editor.onMouseUp((e) => {
      const ev = e.event;
      if (!(ev.ctrlKey || ev.metaKey) || ev.leftButton === false || e.target.type !== monaco.editor.MouseTargetType.CONTENT_TEXT || !e.target.position) return;
      const model = editor.getModel();
      const position = e.target.position;
      const selection = editor.getSelection();
      if (!model || model.getLanguageId() !== 'cpp' || (selection && !selection.isEmpty())) return;
      const word = model.getWordAtPosition(position);
      if (!word) return;
      const at = { x: ev.browserEvent.clientX, y: ev.browserEvent.clientY + 10 };
      void located(model, 'definition', position).then((declared) => {
        const source = sourceOf(model);
        const onIt = (declared ?? []).some((d) => source && sameRef(d, source) && d.line === position.lineNumber && d.column <= position.column && position.column <= (d.endColumn ?? word.endColumn));
        if (onIt) void showUsages(editor, position, at);
      });
    }),
    editor.onContextMenu((e) => {
      e.event.preventDefault();
      useNav.setState({ popup: { kind: 'menu', at: { x: e.event.browserEvent.clientX, y: e.event.browserEvent.clientY }, editor } });
    }),
  ];
  return { dispose: () => disposables.forEach((d) => d.dispose()) };
}
