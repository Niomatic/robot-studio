import { AddDialog } from '@/features/add/AddDialog';
import { ApprovalDialog } from '@/features/agent/ApprovalDialog';
import { McpDialog } from '@/features/agent/McpDialog';
import { HomeView } from '@/features/home/HomeView';
import { Inspector } from '@/features/inspector/Inspector';
import { Outline } from '@/features/outline/Outline';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { InsightPanel } from '@/shell/InsightPanel';
import { Connecting, Toasts } from '@/shell/Toasts';
import { TopBar } from '@/shell/TopBar';
import { WindowBar } from '@/shell/WindowBar';
import { FileWindow } from '@/features/code/FileWindow';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { useShortcuts } from './shortcuts';
import { placeOf, workspaceInfo } from './workspaces';

/**
 * The window: a bar across the top, and under it the place you are working in, filling
 * everything. Panels float over the place: the robot's outline (in Robot), the card of
 * what is selected, and what the pills of the top bar open. Nothing else is on screen.
 *
 * A window of its own (brief 115) is the same composition around one place — or around
 * one source file — with a bar that names it in place of the top bar.
 */
export function App() {
  const ready = useApp((s) => s.project !== null && s.info !== null);
  const connected = useApp((s) => s.connected);
  const workspace = useApp((s) => s.workspace);
  const home = useApp((s) => s.home);
  const port = useApp((s) => s.info?.port);
  useShortcuts();

  if (!ready) return <Connecting />;

  const View = workspaceInfo(workspace).view;
  const own = client.view;
  const file = own && 'file' in own ? own.file : null;
  return (
    // capture_view waits for data-workspace on this element: keep it.
    <div className={`app ${own ? 'own-window' : ''}`} data-connected={connected} data-port={port} data-workspace={workspace}>
      {own ? <WindowBar view={own} /> : <TopBar />}
      <main className="stage">
        <div className="workspace">
          <ErrorBoundary name={home ? 'Home' : 'This place'} resetKey={home ? 'home' : workspace}>
            {home ? <HomeView /> : file ? <FileWindow file={file} /> : <View />}
          </ErrorBoundary>
        </div>
      </main>
      {/* On the Home page no panel floats: there is no place under it. */}
      {!home && placeOf(workspace) === 'assembly' && (
        <ErrorBoundary name="The outline">
          <Outline />
        </ErrorBoundary>
      )}
      {/* Controls and PCB provide their own contextual panels; Project shows files, Build its sheets and Code its tool windows, not what is selected. */}
      {!home && !file && workspace !== 'controls' && workspace !== 'pcb' && workspace !== 'project' && workspace !== 'build' && workspace !== 'code' && (
        <ErrorBoundary name="The inspector">
          <Inspector />
        </ErrorBoundary>
      )}
      <InsightPanel />
      <ErrorBoundary name="The Add dialog">
        <AddDialog />
      </ErrorBoundary>
      <McpDialog />
      <ApprovalDialog />
      <Toasts />
    </div>
  );
}
