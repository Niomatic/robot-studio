import { Bookmark, X } from 'lucide-react';
import { monaco } from '../monaco';
import { uriOf } from '../editor/sources';
import { useApp } from '@/state/store';
import { useCode } from '../ide/codeStore';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** Bookmarks (Alt+2, Shift+F11): the lines marked with F11, with what each line says now. */
export function BookmarksWindow() {
  const bookmarks = useCode((s) => s.bookmarks);
  const projectId = useApp((s) => s.project!.id);
  const open = useCode((s) => s.openFile);
  const lineText = (b: (typeof bookmarks)[number]) => {
    const model = monaco.editor.getModel(uriOf(projectId, b));
    return model && b.line <= model.getLineCount() ? model.getLineContent(b.line).trim() : '';
  };
  return (
    <ToolWindowFrame id="bookmarks">
      <div className="ide-tree">
        {bookmarks.map((b) => (
          <div key={`${b.partId}/${b.path}:${b.line}`} className="ide-row" onClick={() => open(b, b)}>
            <Bookmark size={13} className="accent" />
            <span>
              {b.path}:{b.line}
            </span>
            <span className="meta mono">{lineText(b)}</span>
            <button className="icon-btn sm act" title="Remove" onClick={(e) => { e.stopPropagation(); useCode.setState((s) => ({ bookmarks: s.bookmarks.filter((x) => x !== b) })); }}>
              <X size={12} />
            </button>
          </div>
        ))}
        {!bookmarks.length && <div className="ide-empty">No bookmarks yet. F11 marks the line the caret is on.</div>}
      </div>
    </ToolWindowFrame>
  );
}
