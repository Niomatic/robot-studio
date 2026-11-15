import { ExternalLink, ListTree } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { useApp } from '@/state/store';
import { editorOptions, monaco, studioTheme } from '../monaco';
import { place, runAction } from '../ide/actions';
import { useCode } from '../ide/codeStore';
import { FileIcon } from '../ide/FileIcon';
import { closeNav, goTo, useNav, type Point, type Usage } from '../editor/navigation';
import { ensureModel } from '../editor/sources';
import '../code.css';
import './navigation.css';

/** A popup of a fixed size beside a point of the screen: under it, or above it when there is no room below; never off the screen. */
function useAnchored(at: Point, width: number) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y, ready: false });
  useLayoutEffect(() => {
    const height = box.current?.offsetHeight ?? 0;
    const left = Math.max(8, Math.min(at.x - 24, window.innerWidth - width - 8));
    const below = at.y + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, at.y - height - 26) : below;
    setPos({ left, top, ready: true });
  }, [at.x, at.y, width]);
  return { box, ready: pos.ready, style: { left: pos.left, top: pos.top, width, visibility: pos.ready ? 'visible' : 'hidden' } as const };
}

/** A frame that closes on Escape or a click elsewhere, and keeps its keys to itself. */
function Floating({ at, width, className, onKey, children }: { at: Point; width: number; className: string; onKey?(e: React.KeyboardEvent): boolean; children: ReactNode }) {
  const { box, ready, style } = useAnchored(at, width);
  // A hidden element takes no focus: once placed, the popup has the keys (arrows, Enter, Escape).
  useEffect(() => {
    if (ready) box.current?.focus();
  }, [ready, box]);
  return createPortal(
    <div className="ide-nav-veil" onMouseDown={(e) => e.target === e.currentTarget && closeNav()} onContextMenu={(e) => { e.preventDefault(); closeNav(); }}>
      <div
        ref={box}
        className={`ide-nav ${className}`}
        style={style}
        tabIndex={-1}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') closeNav();
          else if (!onKey?.(e)) return;
          e.preventDefault();
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A used line with the name marked in it. */
function UsedLine({ item, word }: { item: Usage; word: string }) {
  const lead = item.text.length - item.text.trimStart().length;
  const from = Math.max(lead, item.column - 1);
  const to = item.endColumn ? item.endColumn - 1 : from + word.length;
  return (
    <span className="code">
      {item.text.slice(lead, from)}
      <b>{item.text.slice(from, to)}</b>
      {item.text.slice(to).trimEnd()}
    </span>
  );
}

/** Show Usages — Ctrl+Click on a declaration, or Ctrl+Alt+F7: the uses of a name, one row each, in a popup of fixed width beside the cursor. */
function UsagesPopup({ word, items, at, editor }: { word: string; items: Usage[]; at: Point; editor: monaco.editor.ICodeEditor }) {
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('.row.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const files = new Set(items.map((i) => `${i.partId}/${i.path}`)).size;
  const keep = () => {
    closeNav();
    useCode.getState().setFind({ title: `Usages of ${word} · ${items.length} in ${files} ${files === 1 ? 'file' : 'files'}`, items });
    useCode.getState().showTool('find');
  };
  return (
    <Floating
      at={at}
      width={600}
      className="usages"
      onKey={(e) => {
        if (e.key === 'ArrowDown') setSel((s) => Math.min(items.length - 1, s + 1));
        else if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
        else if (e.key === 'Enter' && items[sel]) goTo(editor, items[sel]);
        else return false;
        return true;
      }}
    >
      <div className="head">
        <b>Usages of {word}</b>
        <span className="muted">{items.length ? `${items.length} in ${files} ${files === 1 ? 'file' : 'files'}` : 'none in the project'}</span>
        <span className="grow" />
        {place.editor === editor && items.length > 0 && (
          <button className="icon-btn sm" title="Open in the Find tool window (Alt+F7)" onClick={keep}>
            <ListTree size={14} />
          </button>
        )}
      </div>
      <div className="list" ref={list}>
        {items.map((u, i) => (
          <div key={`${u.partId}/${u.path}:${u.line}:${u.column}`} className={`row${i === sel ? ' sel' : ''}`} onMouseMove={() => i !== sel && setSel(i)} onClick={() => goTo(editor, u)}>
            <FileIcon path={u.path} />
            <UsedLine item={u} word={word} />
            <span className="where">
              {u.path}:{u.line}
            </span>
          </div>
        ))}
        {!items.length && <div className="none">No usages of {word} in the project's files.</div>}
      </div>
    </Floating>
  );
}

/** Quick Definition — Ctrl+Shift+I: the declaration in a small read-only editor of its own size; Enter or F4 goes there. */
function DefinitionPopup({ target, word, at, editor }: { target: Usage; word: string; at: Point; editor: monaco.editor.ICodeEditor }) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    const model = ensureModel(target);
    if (!model || !host.current) return;
    const view = monaco.editor.create(host.current, {
      ...editorOptions(),
      model,
      theme: studioTheme(theme),
      readOnly: true,
      domReadOnly: true,
      glyphMargin: false,
      folding: false,
      codeLens: false,
      stickyScroll: { enabled: false },
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      renderLineHighlight: 'none',
      overviewRulerLanes: 0,
      contextmenu: false,
      fontSize: 12.5,
      lineHeight: 19,
    });
    const marks = view.createDecorationsCollection([{ range: new monaco.Range(target.line, 1, target.line, 1), options: { isWholeLine: true, className: 'ide-def-line' } }]);
    view.revealLineNearTop(target.line);
    return () => {
      marks.clear();
      view.dispose();
    };
  }, [target, theme]);
  return (
    <Floating at={at} width={680} className="definition" onKey={(e) => (e.key === 'Enter' || e.key === 'F4' ? (goTo(editor, target), true) : false)}>
      <div className="head">
        <FileIcon path={target.path} />
        <b>{target.path}</b>
        <span className="muted">
          {target.partId} · line {target.line} · {word}
        </span>
        <span className="grow" />
        <button className="icon-btn sm" title="Go there (Enter, F4)" onClick={() => goTo(editor, target)}>
          <ExternalLink size={14} />
        </button>
      </div>
      <div className="view" ref={host} />
    </Floating>
  );
}

/** The editor's right-click menu (brief 123, the app's one menu): JetBrains' few entries for code, with their keys — and no peek views. */
function EditorMenu({ at, editor }: { at: Point; editor: monaco.editor.ICodeEditor }) {
  const model = editor.getModel();
  const cpp = model?.getLanguageId() === 'cpp';
  const writable = !editor.getOption(monaco.editor.EditorOption.readOnly);
  const inPlace = place.editor === editor;
  const item = (label: string, hint: string, id: string, shown = true): MenuItem | null =>
    shown
      ? {
          label,
          hint,
          run: () => {
            editor.focus();
            if (id.startsWith('place:')) runAction(id.slice(6));
            else editor.trigger('menu', id, null);
          },
        }
      : null;
  const all: (MenuItem | null)[] = [
    item('Show Context Actions', 'Alt+Enter', 'editor.action.quickFix', cpp),
    item('Go to Declaration', 'Ctrl+B', 'editor.action.revealDefinition', cpp),
    item('Go to Implementation', 'Ctrl+Alt+B', 'editor.action.goToImplementation', cpp),
    item('Quick Definition', 'Ctrl+Shift+I', 'robot.quickDefinition', cpp),
    item('Show Usages', 'Ctrl+Alt+F7', 'robot.showUsages', cpp),
    item('Find Usages', 'Alt+F7', 'place:findUsages', cpp && inPlace),
    item('Quick Documentation', 'Ctrl+Q', 'editor.action.showHover'),
    'separator',
    item('Rename…', 'Shift+F6', 'place:rename', cpp && inPlace && writable),
    item('Reformat Code', 'Ctrl+Alt+L', 'editor.action.formatDocument', cpp && writable),
    item('Comment with Line Comment', 'Ctrl+/', 'editor.action.commentLine', writable),
    'separator',
    item('Cut', 'Ctrl+X', 'editor.action.clipboardCutAction', writable),
    item('Copy', 'Ctrl+C', 'editor.action.clipboardCopyAction'),
    item('Paste', 'Ctrl+V', 'editor.action.clipboardPasteAction', writable),
  ];
  // No separator at either end or twice in a row.
  const items = all.filter((x): x is MenuItem => x !== null).filter((x, i, list) => x !== 'separator' || (i > 0 && i < list.length - 1 && list[i - 1] !== 'separator'));
  const word = model && editor.getPosition() ? model.getWordAtPosition(editor.getPosition()!)?.word : undefined;
  return <ContextMenu x={at.x} y={at.y} title={word} items={items} close={closeNav} />;
}

/** Whichever navigation popup is up (one at a time). */
export function NavigationPopups() {
  const popup = useNav((s) => s.popup);
  useEffect(() => closeNav, []);
  if (!popup) return null;
  if (popup.kind === 'usages') return <UsagesPopup key={`${popup.word}:${popup.at.x}:${popup.at.y}`} word={popup.word} items={popup.items} at={popup.at} editor={popup.editor} />;
  if (popup.kind === 'definition') return <DefinitionPopup word={popup.word} target={popup.target} at={popup.at} editor={popup.editor} />;
  return <EditorMenu at={popup.at} editor={popup.editor} />;
}
