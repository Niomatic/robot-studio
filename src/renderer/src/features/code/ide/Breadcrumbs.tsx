import { ChevronRight } from 'lucide-react';
import { enclosing, KIND_LETTER } from '../model/symbols';
import { refKey } from '../editor/sources';
import { useCode } from './codeStore';
import { FileIcon } from './FileIcon';

/** Where the caret is, at the foot of the editor as JetBrains shows it: file › namespace › function. A click goes there. */
export function Breadcrumbs() {
  const active = useCode((s) => s.active);
  const line = useCode((s) => s.caret.line);
  const symbols = useCode((s) => s.symbols);
  const showTool = useCode((s) => s.showTool);
  if (!active) return <div className="ide-crumbs" />;
  const rows = symbols?.key === refKey(active) ? enclosing(symbols.rows, line) : [];
  const go = (target: number) => useCode.setState({ reveal: { ...active, line: target, column: 1, nonce: Date.now() } });
  return (
    <div className="ide-crumbs">
      <button title="Show it in Project (Alt+F1)" onClick={() => showTool('project')}>
        <FileIcon path={active.path} />
        {active.path}
      </button>
      {rows.map((r) => (
        <span key={`${r.line}:${r.name}`} className="ide-crumb">
          <ChevronRight size={12} className="muted" />
          <button onClick={() => go(r.line)}>
            <span className={`ide-sk ${r.kind}`}>{KIND_LETTER[r.kind]}</span>
            {r.name}
          </button>
        </span>
      ))}
    </div>
  );
}
