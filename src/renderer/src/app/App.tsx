import { AddDialog } from '@/features/add/AddDialog';
import { ApprovalDialog } from '@/features/agent/ApprovalDialog';
import { McpDialog } from '@/features/agent/McpDialog';
import { LibrariesDialog } from '@/features/libraries/LibrariesDialog';
import { ToolpathDialog } from '@/features/toolpath/ToolpathDialog';
import { HomeView } from '@/features/home/HomeView';
import { SettingsView } from '@/features/settings/SettingsView';
import { Outline } from '@/features/outline/Outline';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { InsightPanel } from '@/shell/InsightPanel';
import { Connecting, Toasts } from '@/shell/Toasts';
import { TopBar } from '@/shell/TopBar';
import { WindowBar } from '@/shell/WindowBar';
import { FileWindow } from '@/features/code/FileWindow';
import { EditorWindow } from '@/features/editor/EditorWindow';
import { DesignWindow } from '@/features/editor/DesignWindow';
import { DrawingWindow } from '@/features/drawing/DrawingWindow';
import { BoardWindow } from '@/features/build/board/BoardWindow';
import { SourceControlWindow } from '@/features/project/versioning/SourceControlWindow';
import { PrintHandoffDialog } from '@/features/build/workshop/PrintHandoffDialog';
import { isBoardMaking, isDesign, isDrawing, isEditor, isSourceControl } from '@core/windows';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { useShortcuts } from './shortcuts';
import { workspaceInfo } from './workspaces';
import { BackgroundWork } from '@/shell/BackgroundWork';
import { AnnotateLayer } from '@/features/annotate/AnnotateLayer';

/**
 * The window: a bar across the top, and under it the place you are working in, filling
 * everything. Panels float over the place: the robot's outline (in Robot), the details of
 * what is selected when they are asked for, and what the pills of the top bar open.
 * Nothing else is on screen.
 *
 * A window of its own (brief 115) is the same composition around one place — or around
 * one source file, or one sub-assembly or part edited by itself (brief 175) — with a bar
 * that names it in place of the top bar.
 */
export function App() {
  const ready = useApp((s) => s.project !== null && s.info !== null);
  const connected = useApp((s) => s.connected);
  const workspace = useApp((s) => s.workspace);
  const home = useApp((s) => s.home);
  const settings = useApp((s) => s.settingsPage !== null && !client.view);
  const port = useApp((s) => s.info?.port);
  useShortcuts();

  if (!ready) return <Connecting />;

  const View = workspaceInfo(workspace).view;
  const own = client.view;
  const file = own && 'file' in own ? own.file : null;
  const editor = isEditor(own) ? own : null;
  const design = isDesign(own) ? own : null;
  const drawing = isDrawing(own) ? own.drawing : null;
  const making = isBoardMaking(own) ? own.board : null;
  const sourceControl = isSourceControl(own);
  return (
    // capture_view waits for data-workspace on this element: keep it.
    <div className={`app ${own ? 'own-window' : ''}`} data-connected={connected} data-port={port} data-workspace={workspace}>
      {own ? <WindowBar view={own} /> : <TopBar />}
      <main className="stage">
        <div className="workspace">
          <ErrorBoundary name={home ? 'Home' : settings ? 'Settings' : 'This place'} resetKey={home ? 'home' : settings ? 'settings' : workspace}>
            {home ? <HomeView /> : settings ? <SettingsView /> : file ? <FileWindow file={file} /> : editor ? <EditorWindow view={editor} /> : design ? <DesignWindow moduleId={'design' in design ? design.design : undefined} /> : drawing ? <DrawingWindow moduleId={drawing} /> : making ? <BoardWindow boardId={making} /> : sourceControl ? <SourceControlWindow /> : <View />}
          </ErrorBoundary>
        </div>
      </main>
      {/* On the Home page no panel floats: there is no place under it. */}
      {/* The outline belongs to building the robot: in control mode it is put away, so the robot can be watched (brief 139). */}
      {/* The window of one sub-assembly has that sub-assembly's outline; a part by itself has its details instead. */}
      {!home && !settings && workspace === 'assembly' && !(editor && 'part' in editor) && (
        <ErrorBoundary name="The outline">
          <Outline root={editor && 'assembly' in editor ? editor.assembly : undefined} />
        </ErrorBoundary>
      )}
      {/* No card opens on a click (brief 129): each place shows the details of what is selected when asked — the 3D views and the schematic in their Details panel, the PCB in its Properties. */}
      <InsightPanel />
      <ErrorBoundary name="The Add dialog">
        <AddDialog />
      </ErrorBoundary>
      <McpDialog />
      <LibrariesDialog />
      {/* The simulation of a G-code program (brief 211): over any place, as a slice or an agent opens it. */}
      <ErrorBoundary name="The simulation">
        <ToolpathDialog />
      </ErrorBoundary>
      <PrintHandoffDialog />
      <ApprovalDialog />
      <Toasts />
      {!design && <BackgroundWork floating />}
      {/* Notes for the agent (brief 204): what a click writes while Annotate is on, the note being written, the full list. */}
      <ErrorBoundary name="Notes for the agent">
        <AnnotateLayer />
      </ErrorBoundary>
    </div>
  );
}
