import { Bot, Redo2, Undo2 } from 'lucide-react';
import { WORKSPACE_LIST } from '@/app/workspaces';
import { redo, undo, useApp } from '@/state/store';
import { AgentPill, HealthPill } from './Pills';
import { ProjectMenu } from './ProjectMenu';

/** The top bar: which project, which place, is it healthy, is an agent here. */
export function TopBar() {
  const workspace = useApp((s) => s.workspace);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  return (
    <header className="topbar">
      <div className="brand-mark" title="Robot Studio">
        <Bot size={15} strokeWidth={2.4} />
      </div>
      <ProjectMenu />
      <div className="topbar-spacer" />
      <nav className="ws-tabs">
        {WORKSPACE_LIST.map(({ id, label, formal, icon: Icon }, i) => (
          <button key={id} className={`ws-tab ${workspace === id ? 'active' : ''}`} onClick={() => setWorkspace(id)} title={`${formal} (${i + 1})`}>
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>
      <div className="topbar-spacer" />
      <HealthPill />
      <AgentPill />
      <button className="icon-btn" disabled={!canUndo} title="Undo (Ctrl+Z)" onClick={() => void undo()}>
        <Undo2 size={16} />
      </button>
      <button className="icon-btn" disabled={!canRedo} title="Redo (Ctrl+Y)" onClick={() => void redo()}>
        <Redo2 size={16} />
      </button>
    </header>
  );
}
