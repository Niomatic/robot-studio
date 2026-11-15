import { Lock, X } from 'lucide-react';
import { tearOff } from '@/features/windows/tearOff';
import { useApp } from '@/state/store';
import { isGenerated, refKey, sameRef } from '../editor/sources';
import { useCode } from './codeStore';
import { FileIcon } from './FileIcon';

/**
 * The editor's tabs, as JetBrains draws them: the file's icon and name (with its controller
 * when two tabs share a name), a lock on a generated file, a teal dot where an agent changed
 * something the person has not looked at yet. A middle click closes a tab, so does Ctrl+F4; a tab
 * dragged out of the row becomes a window of its own (brief 115), as JetBrains lets an editor tab go.
 */
export function EditorTabs() {
  const tabs = useCode((s) => s.tabs);
  const active = useCode((s) => s.active);
  const authors = useCode((s) => s.authors);
  const project = useApp((s) => s.project)!;
  const open = useCode((s) => s.openFile);
  const close = useCode((s) => s.closeTab);
  const names = new Map<string, number>();
  for (const t of tabs) names.set(t.path, (names.get(t.path) ?? 0) + 1);

  return (
    <div className="ide-tabs" role="tablist">
      {tabs.map((t) => {
        const agent = authors[refKey(t)]?.marks.includes('agent');
        const generated = isGenerated(project, t);
        return (
          <div
            key={refKey(t)}
            role="tab"
            aria-selected={sameRef(t, active)}
            className={`ide-tab${sameRef(t, active) ? ' on' : ''}`}
            title={`${t.partId} · ${t.path}${generated ? ' — generated from the schematic, read only' : ''}`}
            onClick={() => open(t)}
            onAuxClick={(e) => e.button === 1 && close(t)}
            {...tearOff({ file: { partId: t.partId, path: t.path } }, t.path, '.ide-tabs')}
          >
            <FileIcon path={t.path} />
            <span className="nm">{t.path}</span>
            {(names.get(t.path) ?? 0) > 1 && <span className="ctl">{t.partId}</span>}
            {generated && <Lock size={11} className="muted" />}
            {agent && <i className="ide-adot" title="Changed by an agent" />}
            <button
              className="x"
              title="Close (Ctrl+F4)"
              onClick={(e) => {
                e.stopPropagation();
                close(t);
              }}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
