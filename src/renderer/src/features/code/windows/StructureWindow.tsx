import { enclosing, KIND_LETTER } from '../model/symbols';
import { refKey } from '../editor/sources';
import { useCode } from '../ide/codeStore';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** Structure (Alt+7): what the open file holds, nested; the one the caret is in is marked, a click goes there. */
export function StructureWindow() {
  const active = useCode((s) => s.active);
  const symbols = useCode((s) => s.symbols);
  const line = useCode((s) => s.caret.line);
  const rows = active && symbols?.key === refKey(active) ? symbols.rows : [];
  const here = enclosing(rows, line).pop();
  return (
    <ToolWindowFrame id="structure" head={active && <span className="ide-tw-sub">{active.path}</span>}>
      <div className="ide-tree">
        {rows.map((r) => (
          <div key={`${r.line}:${r.name}:${r.level}`} className={`ide-row${here === r ? ' sel' : ''}`} style={{ paddingLeft: 12 + r.level * 16 }} onClick={() => active && useCode.setState({ reveal: { ...active, line: r.line, column: 1, nonce: Date.now() } })}>
            <span className={`ide-sk ${r.kind}`}>{KIND_LETTER[r.kind]}</span>
            <span>{r.name}</span>
            {r.detail && <span className="meta mono">{r.detail}</span>}
          </div>
        ))}
        {!rows.length && <div className="ide-empty">{active ? 'Nothing defined in this file yet.' : 'Open a file to see what it holds.'}</div>}
      </div>
    </ToolWindowFrame>
  );
}
