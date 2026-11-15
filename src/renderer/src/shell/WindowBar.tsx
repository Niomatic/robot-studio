import { Bot, FileCode, PanelTopClose, Redo2, Undo2 } from 'lucide-react';
import { useEffect } from 'react';
import type { WindowView } from '@core/windows';
import { workspaceInfo } from '@/app/workspaces';
import '@/features/windows/windows.css';
import { redo, request, undo, useApp } from '@/state/store';
import { AgentPill, ConnectionPill, HealthPill } from './Pills';

/**
 * The bar of a window of its own (brief 115): what it shows and of which project, the
 * same pills as the main window, and the way back into it. It has no places: the main
 * window keeps the map of the studio.
 */
export function WindowBar({ view }: { view: WindowView }) {
  const project = useApp((s) => s.project!.name);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  const place = 'place' in view ? workspaceInfo(view.place) : null;
  const Icon = place?.icon ?? FileCode;
  const name = 'place' in view ? workspaceInfo(view.place).label : view.file.path;

  // The taskbar and Alt+Tab tell the windows apart by this.
  useEffect(() => {
    document.title = `${name} · ${project} — Robot Studio`;
  }, [name, project]);

  return (
    <header className="topbar window-bar">
      <div className="brand">
        <span className="brand-mark">
          <Bot size={15} strokeWidth={2.4} />
        </span>
        <span className={`window-title ${place ? '' : 'file'}`} title={place?.formal}>
          <Icon size={15} />
          <span className="name">{name}</span>
        </span>
        {'file' in view && <span className="badge accent">{view.file.partId}</span>}
        <span className="brand-slash">/</span>
        <span className="window-project">{project}</span>
      </div>
      <div className="status">
        <ConnectionPill />
        <HealthPill />
        <AgentPill />
        <span className="sep" />
        <button className="icon-btn" disabled={!canUndo} title="Undo (Ctrl+Z)" onClick={() => void undo()}>
          <Undo2 size={16} />
        </button>
        <button className="icon-btn" disabled={!canRedo} title="Redo (Ctrl+Y)" onClick={() => void redo()}>
          <Redo2 size={16} />
        </button>
        <button className="icon-btn" title={place ? 'Back into the main window' : 'Back into the main window, in Code'} onClick={() => void request('window.dock')}>
          <PanelTopClose size={16} />
        </button>
      </div>
    </header>
  );
}
