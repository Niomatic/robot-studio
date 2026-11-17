import { AddDialog } from '@/features/add/AddDialog';
import { ApprovalDialog } from '@/features/agent/ApprovalDialog';
import { McpDialog } from '@/features/agent/McpDialog';
import { LibrariesDialog } from '@/features/libraries/LibrariesDialog';
import { HomeView } from '@/features/home/HomeView';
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
import { workspaceInfo } from './workspaces';
import { BackgroundWork } from '@/shell/BackgroundWork';

/**
 * The window: a bar across the top, and under it the place you are working in, filling
 * everything. Panels float over the place: the robot's outline (in Robot), the details of
 * what is selected when they are asked for, and what the pills of the top bar open.
 * Nothing else is on screen.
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
      {/* The outline belongs to building the robot: in control mode it is put away, so the robot can be watched (brief 139). */}
      {!home && workspace === 'assembly' && (
        <ErrorBoundary name="The outline">
          <Outline />
        </ErrorBoundary>
      )}
      {/* No card opens on a click (brief 129): each place shows the details of what is selected when asked — the 3D views and the schematic in their Details panel, the PCB in its Properties. */}
      <InsightPanel />
      <ErrorBoundary name="The Add dialog">
        <AddDialog />
      </ErrorBoundary>
      <McpDialog />
      <LibrariesDialog />
      <ApprovalDialog />
      <Toasts />
      {/* The server's background work, in the corner where the place has no bar of its own at its foot (brief 154). */}
      <BackgroundWork floating />
    </div>
  );
}
