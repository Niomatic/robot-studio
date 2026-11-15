import { useCode, type FindItem } from '../ide/codeStore';
import { FileIcon } from '../ide/FileIcon';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** One found line, the match itself marked. */
function Line({ item }: { item: FindItem }) {
  const text = item.text;
  const from = Math.max(0, item.column - 1);
  const to = item.endColumn ? Math.max(from, item.endColumn - 1) : from;
  const lead = text.length - text.trimStart().length;
  return (
    <span className="mono">
      {text.slice(lead, from)}
      <mark>{text.slice(from, to)}</mark>
      {text.slice(to).trimEnd()}
    </span>
  );
}

/** Find (Alt+3): what Find in Files or Find Usages found, by file; a click goes there. */
export function FindWindow() {
  const find = useCode((s) => s.find);
  const open = useCode((s) => s.openFile);
  const groups = new Map<string, FindItem[]>();
  for (const item of find?.items ?? []) {
    const key = `${item.partId}/${item.path}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return (
    <ToolWindowFrame id="find" head={find && <span className="ide-tw-sub">{find.title}</span>}>
      {[...groups].map(([key, items]) => (
        <div key={key}>
          <div className="ide-find-file">
            <FileIcon path={items[0].path} />
            {items[0].path}
            <span className="muted">
              {items[0].partId} · {items.length}
            </span>
          </div>
          {items.map((item, i) => (
            <div key={i} className="ide-find-row" onClick={() => open(item, item)}>
              <span className="n">{item.line}</span>
              <Line item={item} />
            </div>
          ))}
        </div>
      ))}
      {!find && <div className="ide-empty">Find in Files (Ctrl+Shift+F) and Find Usages (Alt+F7) put what they find here.</div>}
      {find && !find.items.length && <div className="ide-empty">Nothing found.</div>}
    </ToolWindowFrame>
  );
}
