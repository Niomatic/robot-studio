import { useEffect, type ComponentType } from 'react';
import { WORKSPACES, type Workspace } from '@core/types';
import { ApprovalDialog } from './components/ApprovalDialog';
import { BottomPanel } from './components/BottomPanel';
import { McpDialog, StatusBar, Toasts } from './components/Chrome';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Inspector } from './components/Inspector';
import { Library } from './components/Library';
import { AssemblyTree } from './components/tree/AssemblyTree';
import { TopBar } from './components/TopBar';
import { dispatch, redo, undo, useApp } from './store';
import { Assembly3D } from './views/assembly/Assembly3D';
import { FirmwareView } from './views/firmware/FirmwareView';
import { Mechanical } from './views/mechanical/MechanicalView';
import { Pcb } from './views/Pcb';
import { Schematic } from './views/Schematic';

/** Workspace → view. A workspace appears in the top bar once its view is registered here. */
const VIEWS: Partial<Record<Workspace, ComponentType>> = {
  assembly: Assembly3D,
  schematic: Schematic,
  pcb: Pcb,
  code: FirmwareView,
  mechanical: Mechanical,
};

const AVAILABLE = WORKSPACES.filter((w) => VIEWS[w]);

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      const s = useApp.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        void (e.shiftKey ? redo() : undo());
      } else if (mod && key === 'y') {
        e.preventDefault();
        void redo();
      } else if (mod && key === 'd') {
        e.preventDefault();
        if (s.selection.length === 1) void dispatch({ type: 'part.duplicate', id: s.selection[0] });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        // Delete removes parts only where parts are what you are looking at.
        if (s.workspace === 'pcb') window.dispatchEvent(new CustomEvent('rs:pcb-delete'));
        else if (s.workspace === 'assembly' || s.workspace === 'schematic') {
          if (s.selection.length) void dispatch({ type: 'part.remove', ids: s.selection });
          else if (s.selectedNet) void dispatch({ type: 'net.remove', net: s.selectedNet });
        }
      } else if (e.key === 'Escape') {
        if (s.mcpDialog) s.setMcpDialog(false);
        else {
          s.select([]);
          s.selectNet(null);
          s.selectAssembly(null);
          s.setFocusModule(null);
        }
        window.dispatchEvent(new CustomEvent('rs:escape'));
      } else if (!mod && /^[1-5]$/.test(e.key)) {
        const w = AVAILABLE[Number(e.key) - 1];
        if (w) s.setWorkspace(w);
      } else if (!mod && s.workspace === 'assembly') {
        if (key === 'w' || key === 'g') s.setTransformMode('translate');
        else if (key === 'e' || key === 'r') s.setTransformMode('rotate');
        else if (key === 'f') window.dispatchEvent(new CustomEvent('rs:fit'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  const ready = useApp((s) => s.project !== null && s.info !== null);
  const connected = useApp((s) => s.connected);
  const workspace = useApp((s) => s.workspace);
  const port = useApp((s) => s.info?.port);
  useShortcuts();

  if (!ready) {
    return (
      <div className="offline">
        <div>
          <div className="spinner" />
          <div style={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}>Connecting to Robot Studio…</div>
          <div className="small">The studio core runs inside the desktop app. Start it with “npm run dev”.</div>
        </div>
      </div>
    );
  }

  const View = VIEWS[workspace] ?? Assembly3D;
  return (
    <div className="app" data-connected={connected} data-port={port} data-workspace={workspace}>
      <TopBar available={AVAILABLE} />
      <aside className="sidebar">
        <ErrorBoundary name="The library">
          <Library />
          <AssemblyTree />
        </ErrorBoundary>
      </aside>
      <main className="main">
        <div className="workspace">
          <ErrorBoundary name="This workspace" resetKey={workspace}>
            <View />
          </ErrorBoundary>
        </div>
        <ErrorBoundary name="The bottom panel">
          <BottomPanel />
        </ErrorBoundary>
      </main>
      <ErrorBoundary name="The inspector">
        <Inspector />
      </ErrorBoundary>
      <StatusBar />
      <McpDialog />
      <ApprovalDialog />
      <Toasts />
    </div>
  );
}
