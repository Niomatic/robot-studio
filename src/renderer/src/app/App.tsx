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
import { useApp } from '@/state/store';
import { useShortcuts } from './shortcuts';
import { placeOf, workspaceInfo } from './workspaces';

/**
 * The window: a bar across the top, and under it the place you are working in, filling
 * everything. Panels float over the place: the robot's outline (in Robot), the card of
 * what is selected, and what the pills of the top bar open. Nothing else is on screen.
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
  return (
    // capture_view waits for data-workspace on this element: keep it.
    <div className="app" data-connected={connected} data-port={port} data-workspace={workspace}>
      <TopBar />
      <main className="stage">
        <div className="workspace">
          <ErrorBoundary name={home ? 'Home' : 'This place'} resetKey={home ? 'home' : workspace}>
            {home ? <HomeView /> : <View />}
          </ErrorBoundary>
        </div>
      </main>
      {/* On the Home page no panel floats: there is no place under it. */}
      {!home && placeOf(workspace) === 'assembly' && (
        <ErrorBoundary name="The outline">
          <Outline />
        </ErrorBoundary>
      )}
      {/* Controls and PCB provide their own contextual panels; Project shows files and Build its sheets, not what is selected. */}
      {!home && workspace !== 'controls' && workspace !== 'pcb' && workspace !== 'project' && workspace !== 'build' && (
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
