import { Bug, ChevronDown, FilePlus, FolderOpen, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { dispatch, request, useApp } from '@/state/store';
import { TextField } from '@/ui/TextField';

/** The project's name in the top bar; clicking it opens what can be done with the project as a whole. */
export function ProjectMenu() {
  const name = useApp((s) => s.project!.name);
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
      <button className="project-btn" onClick={() => setOpen(!open)} title="Project">
        <span className="name">{name}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="menu">
          <TextField className="input" value={name} onCommit={(next) => void dispatch({ type: 'project.meta', name: next })} />
          <hr />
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
