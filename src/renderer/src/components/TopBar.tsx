import { Bot, Boxes, Bug, ChevronDown, CircuitBoard, CodeXml, FilePlus, FolderOpen, Redo2, Save, Undo2, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '@core/types';
import { dispatch, redo, request, undo, useApp } from '../store';
import { TextField } from './common';

export const WORKSPACE_META: Record<Workspace, { label: string; icon: LucideIcon }> = {
  assembly: { label: '3D Assembly', icon: Boxes },
  schematic: { label: 'Schematic', icon: Workflow },
  pcb: { label: 'PCB', icon: CircuitBoard },
  code: { label: 'Firmware', icon: CodeXml },
  mechanical: { label: 'Mechanical', icon: Wrench },
};

function FileMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const run = (fn: () => Promise<unknown>) => () => {
    setOpen(false);
    void fn();
  };

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn ghost sm" onClick={() => setOpen(!open)}>
        File <ChevronDown size={13} />
      </button>
      {open && (
        <div className="menu">
          <button onClick={run(() => request('project.new', { name: 'Untitled robot' }))}>
            <FilePlus size={14} /> New project
          </button>
          <button onClick={run(() => request('project.sample', { id: 'hexapod' }))} title="The reference hexapod, rebuilt from scratch as a new project">
            <Bug size={14} /> Open sample robot
          </button>
          <button disabled={!desktop} onClick={run(() => request('project.open'))}>
            <FolderOpen size={14} /> Open…
          </button>
          <button
            disabled={!desktop}
            onClick={run(async () => {
              const r = await request<{ path?: string }>('project.saveAs');
              if (r?.path) toast('info', `Saved to ${r.path}`);
            })}
          >
            <Save size={14} /> Save a copy as…
          </button>
          <hr />
          <div className="small muted" style={{ padding: '4px 9px 6px' }}>
            Changes are saved automatically.
          </div>
        </div>
      )}
    </div>
  );
}

export function TopBar({ available }: { available: Workspace[] }) {
  const project = useApp((s) => s.project)!;
  const workspace = useApp((s) => s.workspace);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  const info = useApp((s) => s.info);
  const lastActivity = useApp((s) => s.activity[s.activity.length - 1]?.id ?? 0);
  const setMcpDialog = useApp((s) => s.setMcpDialog);

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <Bot size={15} strokeWidth={2.4} />
        </div>
        Robot Studio
      </div>
      <FileMenu />
      <TextField className="project-name" value={project.name} onCommit={(name) => void dispatch({ type: 'project.meta', name })} />
      <div className="topbar-spacer" />
      <nav className="ws-tabs">
        {available.map((w, i) => {
          const { label, icon: Icon } = WORKSPACE_META[w];
          return (
            <button key={w} className={`ws-tab ${workspace === w ? 'active' : ''}`} onClick={() => setWorkspace(w)} title={`${label} (${i + 1})`}>
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </nav>
      <div className="topbar-spacer" />
      <button className="icon-btn" disabled={!canUndo} title="Undo (Ctrl+Z)" onClick={() => void undo()}>
        <Undo2 size={16} />
      </button>
      <button className="icon-btn" disabled={!canRedo} title="Redo (Ctrl+Y)" onClick={() => void redo()}>
        <Redo2 size={16} />
      </button>
      <button className="mcp-pill" title="AI agents connect here — click for setup" onClick={() => setMcpDialog(true)}>
        <span key={lastActivity} className="dot pulse" />
        MCP :{info?.port}
      </button>
    </header>
  );
}
