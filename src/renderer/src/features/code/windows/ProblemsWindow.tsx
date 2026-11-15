import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { sameRef } from '../editor/sources';
import { useCode } from '../ide/codeStore';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';
import type { Problem } from '../ide/useMarkers';

const ICON = { error: CircleAlert, warning: TriangleAlert, info: Info };

/** Problems (Alt+6): what clangd and the compiler say, for the open file or for the whole controller; a click goes there. */
export function ProblemsWindow({ markers }: { markers: Problem[] }) {
  const active = useCode((s) => s.active);
  const open = useCode((s) => s.openFile);
  const [scope, setScope] = useState<'file' | 'controller'>('file');
  const file = markers.filter((m) => sameRef(m, active));
  const controller = markers.filter((m) => m.partId === active?.partId);
  const list = (scope === 'file' ? file : controller).sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1) || a.path.localeCompare(b.path) || a.line - b.line);
  return (
    <ToolWindowFrame
      id="problems"
      head={
        <div className="ide-tw-tabs">
          <button className={scope === 'file' ? 'on' : ''} onClick={() => setScope('file')}>
            This file <span>{file.length}</span>
          </button>
          <button className={scope === 'controller' ? 'on' : ''} onClick={() => setScope('controller')}>
            {active?.partId ?? 'Controller'} <span>{controller.length}</span>
          </button>
        </div>
      }
    >
      {list.map((p, i) => {
        const Icon = ICON[p.severity];
        return (
          <div key={i} className="ide-problem" onClick={() => open(p, p)}>
            <Icon size={14} className={`sev-${p.severity}`} />
            <span className="msg">
              {p.message}
              <span className="src">{p.source}</span>
            </span>
            <span className="loc">
              {p.path}:{p.line}
            </span>
          </div>
        );
      })}
      {!list.length && <div className="ide-empty">No problems — clangd and the last build have nothing to say{scope === 'file' ? ' about this file' : ''}.</div>}
    </ToolWindowFrame>
  );
}
