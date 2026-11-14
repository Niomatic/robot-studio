import { Bug, ChevronDown, FilePlus, FolderOpen, Save, Table } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { joints } from '@core/joints';
import { dispatch, request, useApp, useLookup } from '@/state/store';
import { TextField } from '@/ui/TextField';

/** What the robot is for, in the owner's words. Agents read it too. */
function Description() {
  const description = useApp((s) => s.project!.description);
  const [text, setText] = useState(description);
  useEffect(() => setText(description), [description]);
  return (
    <textarea
      className="input"
      rows={3}
      value={text}
      placeholder="What is this robot for? Agents read this too."
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.stopPropagation()}
      onBlur={() => text !== description && void dispatch({ type: 'project.meta', description: text })}
    />
  );
}

/** The project's name in the top bar; clicking it opens what can be done with the project as a whole. */
export function ProjectMenu() {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const version = useApp((s) => s.info?.version);
  const filePath = useApp((s) => s.filePath);
  const toast = useApp((s) => s.toast);
  const setDrawer = useApp((s) => s.setDrawer);
  const lookup = useLookup();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const mass = useMemo(() => (open ? totalMass(buildBom(project, lookup)) : 0), [open, project, lookup]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const run = (fn: () => unknown) => () => {
    setOpen(false);
    void fn();
  };

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="project-btn" onClick={() => setOpen(!open)} title="Project">
        <span className="name">{project.name}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="menu">
          <TextField className="input" value={project.name} onCommit={(next) => void dispatch({ type: 'project.meta', name: next })} />
          <Description />
          <div className="about">
            {project.parts.length} parts · {mass >= 1000 ? `${(mass / 1000).toFixed(2)} kg` : `${mass} g`} · {joints(project).length} joints · {project.nets.length} connections · {project.firmware.length} code files
          </div>
          <button onClick={run(() => setDrawer('bom'))} title="Everything to buy and everything to make">
            <Table size={14} /> Parts list
          </button>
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
          <div className="about" title={filePath}>
            Saved automatically to {filePath.split(/[\\/]/).pop()} · Robot Studio {version}
          </div>
        </div>
      )}
    </div>
  );
}
