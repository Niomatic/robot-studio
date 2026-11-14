import { Bot, Moon, Redo2, Sun, Undo2 } from 'lucide-react';
import { WORKSPACE_LIST, placeOf } from '@/app/workspaces';
import { goHome } from '@/features/home/goHome';
import { redo, undo, useApp } from '@/state/store';
import { AgentPill, ConnectionPill, HealthPill } from './Pills';
import { ProjectMenu } from './ProjectMenu';

/** The bar across the top: which project, the places by name, is it healthy, is an agent here. */
export function TopBar() {
  const workspace = useApp((s) => s.workspace);
  const home = useApp((s) => s.home);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  const theme = useApp((s) => s.theme);
  const setTheme = useApp((s) => s.setTheme);
  return (
    <header className="topbar">
      <div className="brand">
        {/* "Robot Studio" opens the Home page (brief 102); a second click goes back to where you were. */}
        <button className={`brand-home ${home ? 'active' : ''}`} title={home ? 'Back to the project' : 'Home — recent projects, new and open'} onClick={() => (home ? useApp.getState().setHome(false) : void goHome())}>
          <span className="brand-mark">
            <Bot size={15} strokeWidth={2.4} />
          </span>
          <span className="brand-name">Robot Studio</span>
        </button>
        <span className="brand-slash">/</span>
        <ProjectMenu />
      </div>
      <nav className="ws-tabs">
        {WORKSPACE_LIST.map(({ id, label, formal, icon: Icon }, i) => (
          // The name is always shown: an icon alone tells nobody where it leads (brief 39).
          <button key={id} className={`ws-tab ${!home && placeOf(workspace) === id ? 'active' : ''}`} onClick={() => setWorkspace(id)} title={`${formal} (${i + 1})`}>
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>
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
        <button className="icon-btn" title={theme === 'dark' ? 'Light window' : 'Dark window'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}
