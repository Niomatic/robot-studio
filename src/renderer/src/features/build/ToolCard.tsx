import { ChevronRight, Ellipsis, FolderOpen, Square, Trash2, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { extensionTarget } from '@core/extensions';
import type { Extension } from '@core/types';
import { request, useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { ToolActionButton } from './apps/ToolActionButton';
import { ToolDetails } from './apps/ToolDetails';
import { runningTool, toolActionState } from './apps/toolActions';
import { ToolAvatar } from './ToolAvatar';
import type { Tools } from './useExtensions';

export function ToolCard({ extension, tools, open, toggle }: { extension: Extension; tools: Tools; open: boolean; toggle(): void }) {
  const project = useApp((s) => s.project)!;
  const run = useApp((s) => s.run);
  const desktop = useApp((s) => s.info?.desktop);
  const [menu, setMenu] = useState<{ anchor: HTMLElement } | { x: number; y: number } | null>(null);
  const bodyId = useId();
  const target = extensionTarget(project, extension);
  const facts = tools.state?.items[extension.id];
  const missing = facts?.missing.length ?? 0;
  const active = runningTool(extension, run);
  const [primary, ...secondary] = extension.actions;
  const availability = primary && toolActionState(extension.id, primary, run, tools.state);

  const items: MenuItem[] = [
    { label: 'Show its folder', icon: <FolderOpen size={14} />, disabled: !desktop || !facts || missing === extension.files.length, hint: desktop ? undefined : 'desktop app', run: () => tools.reveal(extension.id) },
    'separator',
    { label: 'Remove from the project', icon: <Trash2 size={14} />, disabled: active, run: () => void tools.remove(extension) },
  ];

  return (
    <article className={`ba-tool${open ? ' open' : ''}${active ? ' running' : ''}`} id={`bd-tool-${extension.id}`} onContextMenu={(event) => {
      event.preventDefault();
      setMenu({ x: event.clientX, y: event.clientY });
    }}>
      <header className="ba-tool-head">
        <button type="button" className="ba-tool-toggle" aria-expanded={open} aria-controls={bodyId} title={open ? 'Hide tool details' : 'Show tool details'} onClick={toggle}>
          <ToolAvatar extension={extension} size={40} />
          <span className="ba-tool-identity">
            <strong dir="auto">{extension.title}</strong>
            {(target || !primary || active || missing > 0) && (
              <span className="ba-tool-meta">
                {target && <span>For {target}</span>}
                {!primary && <span>Files only</span>}
                {active && <span className="ba-tool-running"><i /> Running</span>}
                {missing > 0 && <span className="ba-tool-missing"><TriangleAlert size={12} aria-hidden="true" /> {missing} missing</span>}
              </span>
            )}
          </span>
          <ChevronRight className="ba-tool-chevron" size={16} aria-hidden="true" />
        </button>
        <div className="ba-tool-controls">
          {primary && <ToolActionButton id={extension.id} action={primary} tools={tools} primary />}
          {active && (
            <button type="button" className="btn sm" title="Stop the program" onClick={() => void request('run.stop')}>
              <Square size={13} aria-hidden="true" /> Stop
            </button>
          )}
          <button type="button" className="icon-btn sm" aria-label={`More actions for ${extension.title}`} aria-haspopup="menu" aria-expanded={!!menu}
            onClick={(event) => setMenu(menu ? null : { anchor: event.currentTarget })}>
            <Ellipsis size={16} aria-hidden="true" />
          </button>
        </div>
      </header>
      {availability?.blocked && !availability.running && <p className="ba-tool-action-note">{availability.blocked}</p>}
      <div className="ba-tool-body" id={bodyId} hidden={!open}>
        {open && (
          <ToolDetails extension={extension} tools={tools} actions={secondary.length ? secondary.map((action) => (
            <ToolActionButton key={action.id} id={extension.id} action={action} tools={tools} />
          )) : undefined} />
        )}
      </div>
      {menu && <ContextMenu {...menu} title={extension.title} items={items} close={() => setMenu(null)} />}
    </article>
  );
}
