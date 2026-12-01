import { AppWindow, Bot, Moon, Redo2, Settings, Sun, Undo2 } from 'lucide-react';
import { useRef } from 'react';
import { heldPlaces } from '@core/windows';
import { WORKSPACE_LIST, placeOf } from '@/app/workspaces';
import { goHome } from '@/features/home/goHome';
import { tearOff } from '@/features/windows/tearOff';
import { scopeName } from '@core/history';
import { redo, undo, useApp, useHistory } from '@/state/store';
import { useBarRows } from './barRows';
import { GitMenu } from './GitMenu';
import { AgentPill, HealthPill } from './Pills';
import { ProjectMenu } from './ProjectMenu';

/** The bar across the top: which project, the places by name, is it healthy, is an agent here. */
export function TopBar() {
  const workspace = useApp((s) => s.workspace);
  const home = useApp((s) => s.home);
  const settingsOpen = useApp((s) => s.settingsPage !== null);
  const openSettings = useApp((s) => s.openSettings);
  const setWorkspace = useApp((s) => s.setWorkspace);
  // This place's own Undo and Redo (brief 191).
  const { scope: historyPlace, canUndo, canRedo } = useHistory();
  const theme = useApp((s) => s.theme);
  const setTheme = useApp((s) => s.setTheme);
  // The places that are in a window of their own (brief 115): their tabs stay, and lead there.
  const windows = useApp((s) => s.windows);
  const out = heldPlaces(windows);
  // One row when everything fits beside the places, two when it does not (brief 39).
  const bar = useRef<HTMLElement>(null);
  useBarRows(bar);
  return (
    <header className="topbar" ref={bar}>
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
        {WORKSPACE_LIST.map(({ id, label, formal, icon: Icon }, i) => {
          const isOut = id !== 'controls' && out.includes(id);
          return (
            // The name is always shown: an icon alone tells nobody where it leads (brief 39). Dragged out of the bar, a place becomes a window.
            <button
              key={id}
              className={`ws-tab ${!home && !settingsOpen && !isOut && placeOf(workspace) === id ? 'active' : ''} ${isOut ? 'is-out' : ''}`}
              onClick={() => setWorkspace(id)}
              title={isOut ? `${label} is in a window of its own — click to bring it forward (${i + 1})` : `${formal} (${i + 1}) — drag it out of the bar, or Shift+click, for a window of its own`}
              {...(id !== 'controls' && !isOut ? tearOff({ place: id }, label, '.topbar') : {})}
            >
              <Icon size={15} />
              {label}
              {isOut && <AppWindow className="out-mark" size={12} />}
            </button>
          );
        })}
      </nav>
      <div className="status">
        <HealthPill />
        <AgentPill />
        <span className="sep" />
        <button className="icon-btn" disabled={!canUndo} title={`Undo in ${scopeName(historyPlace)} (Ctrl+Z)`} onClick={() => void undo()}>
          <Undo2 size={16} />
        </button>
        <button className="icon-btn" disabled={!canRedo} title={`Redo in ${scopeName(historyPlace)} (Ctrl+Y)`} onClick={() => void redo()}>
          <Redo2 size={16} />
        </button>
        {/* Where the project's Git stands (brief 271); Source Control opens from it in a window of its own. */}
        <GitMenu />
        <button className="icon-btn" title={theme === 'dark' ? 'Light window' : 'Dark window'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        {/* Settings (brief 180): the person's own for every project, and what the open project sets for itself. */}
        <button className={`icon-btn ${settingsOpen ? 'on' : ''}`} title={settingsOpen ? 'Close settings (Esc)' : 'Settings (Ctrl+,)'} aria-pressed={settingsOpen} onClick={() => openSettings(settingsOpen ? null : undefined)}>
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}
