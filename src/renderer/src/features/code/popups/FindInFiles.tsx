import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { searchCode, type CodeSearchHit } from '@core/codeSearch';
import { useApp } from '@/state/store';
import { textOf } from '../editor/sources';
import { useCode } from '../ide/codeStore';
import { filesOf, type Controller } from '../ide/controllers';
import { FileIcon } from '../ide/FileIcon';

const close = () => useCode.getState().setPopup(null);

/** A found line with the match marked. */
function Hit({ hit }: { hit: CodeSearchHit }) {
  const lead = hit.text.length - hit.text.trimStart().length;
  const at = Math.max(lead, hit.column - 1);
  return (
    <span className="mono">
      {hit.text.slice(lead, at)}
      <mark>{hit.text.slice(at, at + hit.length)}</mark>
      {hit.text.slice(at + hit.length).trimEnd()}
    </span>
  );
}

/**
 * Find in Files (Ctrl+Shift+F), as JetBrains' popup: the text (match case, whole words, a regular
 * expression), where to look (all the code or one controller), the lines it is on, and the
 * picked one in context below. Enter opens it; Ctrl+Enter keeps the list in the Find window.
 */
export function FindInFiles({ initial, controllers }: { initial: string; controllers: Controller[] }) {
  const project = useApp((s) => s.project)!;
  const open = useCode((s) => s.openFile);
  const [query, setQuery] = useState(initial);
  const [opts, setOpts] = useState({ matchCase: false, wholeWord: false, regex: false });
  const [scope, setScope] = useState('All');
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const files = useMemo(
    () => controllers.filter((c) => scope === 'All' || c.part.id === scope).flatMap((c) => filesOf(c, project.firmware).map((f) => ({ partId: f.partId, path: f.path, content: textOf(project, f) ?? '' }))),
    [controllers, project, scope],
  );
  const found = useMemo(() => {
    if (!query) return { hits: [] as CodeSearchHit[], truncated: false, error: '' };
    try {
      return { ...searchCode(files, { query, ...opts }), error: '' };
    } catch (error) {
      return { hits: [] as CodeSearchHit[], truncated: false, error: (error as Error).message };
    }
  }, [files, query, opts]);
  useEffect(() => setSel(0), [query, opts, scope]);
  useEffect(() => { list.current?.querySelector('.ide-find-row.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const hit = found.hits[sel];
  const context = hit ? (textOf(project, hit) ?? '').split('\n') : [];
  const go = (h: CodeSearchHit | undefined) => {
    if (!h) return;
    close();
    open(h, { line: h.line, column: h.column });
  };
  const keep = () => {
    close();
    useCode.getState().setFind({ title: `“${query}” · ${found.hits.length}${found.truncated ? '+' : ''} matches in ${new Set(found.hits.map((h) => `${h.partId}/${h.path}`)).size} files`, items: found.hits.map((h) => ({ partId: h.partId, path: h.path, line: h.line, column: h.column, endColumn: h.column + h.length, text: h.text })) });
    useCode.getState().showTool('find');
  };
  const toggle = (k: keyof typeof opts) => setOpts((o) => ({ ...o, [k]: !o[k] }));

  return createPortal(
    <div className="ide-pop-veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        className="ide-pop find"
        role="dialog"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'ArrowDown') setSel((s) => Math.min(found.hits.length - 1, s + 1));
          else if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
          else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) keep();
          else if (e.key === 'Enter') go(hit);
          else if (e.key === 'Escape') close();
          else if (e.altKey && e.code === 'KeyC') toggle('matchCase');
          else if (e.altKey && e.code === 'KeyW') toggle('wholeWord');
          else if (e.altKey && e.code === 'KeyX') toggle('regex');
          else return;
          e.preventDefault();
        }}
      >
        <div className="ide-pop-head">
          <span className="ide-pop-title">Find in Files</span>
          <span className="grow" />
          <div className="ide-pop-tabs">
            {['All', ...controllers.map((c) => c.part.id)].map((s) => (
              <button key={s} className={s === scope ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setScope(s)}>
                {s === 'All' ? 'All code' : s}
              </button>
            ))}
          </div>
        </div>
        <label className="ide-pop-input">
          <Search size={15} />
          <input autoFocus spellCheck={false} placeholder="Text to find" value={query} onFocus={(e) => e.target.select()} onChange={(e) => setQuery(e.target.value)} />
          <button className={`tog${opts.matchCase ? ' on' : ''}`} title="Match case (Alt+C)" onMouseDown={(e) => e.preventDefault()} onClick={() => toggle('matchCase')}>Cc</button>
          <button className={`tog${opts.wholeWord ? ' on' : ''}`} title="Words (Alt+W)" onMouseDown={(e) => e.preventDefault()} onClick={() => toggle('wholeWord')}>W</button>
          <button className={`tog${opts.regex ? ' on' : ''}`} title="Regular expression (Alt+X)" onMouseDown={(e) => e.preventDefault()} onClick={() => toggle('regex')}>.*</button>
        </label>
        <div className="ide-pop-list find" ref={list}>
          {found.hits.map((h, i) => (
            <div key={`${h.partId}/${h.path}:${h.line}:${h.column}`} className={`ide-find-row${i === sel ? ' sel' : ''}`} onMouseMove={() => i !== sel && setSel(i)} onClick={() => go(h)}>
              <span className="where">
                <FileIcon path={h.path} />
                {h.path}:{h.line}
              </span>
              <Hit hit={h} />
            </div>
          ))}
          {!found.hits.length && <div className="ide-pop-empty">{found.error || (query ? 'No matches.' : 'Type to search every source file of the robot.')}</div>}
        </div>
        {hit && (
          <div className="ide-find-preview">
            {context.slice(Math.max(0, hit.line - 4), hit.line + 4).map((l, i) => {
              const n = Math.max(0, hit.line - 4) + i + 1;
              return (
                <div key={n} className={n === hit.line ? 'cur' : ''}>
                  <span className="n">{n}</span>
                  <span className="mono">{l || ' '}</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="ide-pop-foot">
          <span>{query ? `${found.hits.length}${found.truncated ? '+' : ''} matches in ${new Set(found.hits.map((h) => `${h.partId}/${h.path}`)).size} files` : ''}</span>
          <span className="grow" />
          <span>↑ ↓ move</span>
          <span>Enter open</span>
          <span>Ctrl+Enter open in Find</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
