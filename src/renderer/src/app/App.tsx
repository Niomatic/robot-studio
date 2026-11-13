import { ApprovalDialog } from '@/features/agent/ApprovalDialog';
import { McpDialog } from '@/features/agent/McpDialog';
import { Inspector } from '@/features/inspector/Inspector';
import { Outline } from '@/features/outline/Outline';
import { BottomDrawer } from '@/shell/BottomDrawer';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { StatusStrip } from '@/shell/StatusStrip';
import { Connecting, Toasts } from '@/shell/Toasts';
import { TopBar } from '@/shell/TopBar';
import { useApp } from '@/state/store';
import { useShortcuts } from './shortcuts';
import { workspaceInfo } from './workspaces';

/**
 * The window: a top bar, the robot's outline on the left, the place you are working in,
 * what is selected on the right, and one status line. Everything else opens on request.
 */
export function App() {
  const ready = useApp((s) => s.project !== null && s.info !== null);
  const connected = useApp((s) => s.connected);
  const workspace = useApp((s) => s.workspace);
  const port = useApp((s) => s.info?.port);
  useShortcuts();

  if (!ready) return <Connecting />;

  const View = workspaceInfo(workspace).view;
  return (
    // capture_view waits for data-workspace on this element: keep it.
    <div className="app" data-connected={connected} data-port={port} data-workspace={workspace}>
      <TopBar />
      <aside className="sidebar">
        <ErrorBoundary name="The outline">
          <Outline />
        </ErrorBoundary>
      </aside>
      <main className="main">
        <div className="workspace">
          <ErrorBoundary name="This place" resetKey={workspace}>
            <View />
          </ErrorBoundary>
        </div>
        <BottomDrawer />
      </main>
      <ErrorBoundary name="The inspector">
        <Inspector />
      </ErrorBoundary>
      <StatusStrip />
      <McpDialog />
      <ApprovalDialog />
      <Toasts />
    </div>
  );
}
