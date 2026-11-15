import { ExternalLink, ListTree } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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

/** The editor's right-click menu: JetBrains' few entries for code, with their keys — and no peek views. */
function EditorMenu({ at, editor }: { at: Point; editor: monaco.editor.ICodeEditor }) {
  const model = editor.getModel();
  const cpp = model?.getLanguageId() === 'cpp';
  const writable = !editor.getOption(monaco.editor.EditorOption.readOnly);
  const inPlace = place.editor === editor;
  const run = (id: string) => () => {
    closeNav();
    editor.focus();
    if (id.startsWith('place:')) runAction(id.slice(6));
    else editor.trigger('menu', id, null);
  };
  const items: ({ label: string; keys?: string; run(): void } | null)[] = [
    cpp ? { label: 'Show Context Actions', keys: 'Alt+Enter', run: run('editor.action.quickFix') } : null,
    cpp ? { label: 'Go to Declaration', keys: 'Ctrl+B', run: run('editor.action.revealDefinition') } : null,
    cpp ? { label: 'Go to Implementation', keys: 'Ctrl+Alt+B', run: run('editor.action.goToImplementation') } : null,
    cpp ? { label: 'Quick Definition', keys: 'Ctrl+Shift+I', run: run('robot.quickDefinition') } : null,
    cpp ? { label: 'Show Usages', keys: 'Ctrl+Alt+F7', run: run('robot.showUsages') } : null,
    cpp && inPlace ? { label: 'Find Usages', keys: 'Alt+F7', run: run('place:findUsages') } : null,
    { label: 'Quick Documentation', keys: 'Ctrl+Q', run: run('editor.action.showHover') },
    null,
    cpp && inPlace && writable ? { label: 'Rename…', keys: 'Shift+F6', run: run('place:rename') } : null,
    cpp && writable ? { label: 'Reformat Code', keys: 'Ctrl+Alt+L', run: run('editor.action.formatDocument') } : null,
    writable ? { label: 'Comment with Line Comment', keys: 'Ctrl+/', run: run('editor.action.commentLine') } : null,
    null,
    writable ? { label: 'Cut', keys: 'Ctrl+X', run: run('editor.action.clipboardCutAction') } : null,
    { label: 'Copy', keys: 'Ctrl+C', run: run('editor.action.clipboardCopyAction') },
    writable ? { label: 'Paste', keys: 'Ctrl+V', run: run('editor.action.clipboardPasteAction') } : null,
  ];
  // No separator at the ends or twice in a row.
  const shown = items.filter((it, i, all) => it !== null || (i > 0 && all[i - 1] !== null && all.slice(i + 1).some((x) => x !== null)));
  const actions = shown.filter((x): x is NonNullable<typeof x> => !!x);
  const [sel, setSel] = useState(0);
  return (
    <Floating
      at={{ x: at.x + 24, y: at.y - 4 }}
      width={270}
      className="menu"
      onKey={(e) => {
        if (e.key === 'ArrowDown') setSel((s) => Math.min(actions.length - 1, s + 1));
        else if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
        else if (e.key === 'Enter') actions[sel]?.run();
        else return false;
        return true;
      }}
    >
      {shown.map((it, i) =>
        it ? (
          <button key={it.label} className={`item${actions.indexOf(it) === sel ? ' sel' : ''}`} onMouseMove={() => setSel(actions.indexOf(it))} onClick={it.run}>
            <span>{it.label}</span>
            {it.keys && <kbd>{it.keys}</kbd>}
          </button>
        ) : (
          <div key={`sep${i}`} className="sep" />
        ),
      )}
    </Floating>
  );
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
